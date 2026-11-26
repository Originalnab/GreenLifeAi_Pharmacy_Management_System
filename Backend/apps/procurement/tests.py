from decimal import Decimal
from django.test import TestCase
from rest_framework.test import APIClient

from apps.administration.models import Organization, Branch, StorageLocation
from apps.authentication.models import User
from apps.catalogue.models import Category, DosageForm, Product
from apps.inventory.models import Batch, StockBalance, StockMovement
from apps.parties.models import Supplier
from apps.procurement.models import PurchaseOrder, GoodsReceiptNote


class ProcurementIntegrityTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.org = Organization.objects.create(code='GL-TEST', legal_name='GreenLife Test Pharmacy', trading_name='GreenLife Test')
        self.branch = Branch.objects.create(
            organization=self.org, name='Main Branch', code='MAIN',
            premises_license_number='PCN-001', superintendent_name='Dr. Test',
            superintendent_pcn_number='SUP-001', address='Accra', phone='0200000000'
        )
        self.loc = StorageLocation.objects.create(branch=self.branch, code='DISP-01', name='Main Dispensary', type='DISPENSARY_SHELF')
        self.user = User.objects.create(username='testadmin', email='admin@greenlife.test', name='Test Admin', role='Super Admin')
        self.supplier = Supplier.objects.create(organization=self.org, code='SUP-01', name='Kindness Pharma', telephone='0200000001')
        self.cat = Category.objects.create(code='GEN', name='General')
        self.df = DosageForm.objects.create(code='TAB', name='Tablet', default_base_unit='Tablet')
        self.product_a = Product.objects.create(
            branch=self.branch,
            product_code='MED-A',
            brand_name='Paracetamol 500mg',
            generic_name='Paracetamol',
            category=self.cat,
            dosage_form=self.df,
            base_dispensing_unit='Tablet',
            cost_price_base=Decimal('5.0000'),
            selling_price_base=Decimal('10.0000'),
            is_active=True,
        )
        self.product_b = Product.objects.create(
            branch=self.branch,
            product_code='MED-B',
            brand_name='Amoxicillin 500mg',
            generic_name='Amoxicillin',
            category=self.cat,
            dosage_form=self.df,
            base_dispensing_unit='Capsule',
            cost_price_base=Decimal('8.0000'),
            selling_price_base=Decimal('15.0000'),
            is_active=True,
        )

    def test_pending_po_edit_preserves_status_and_no_duplicates(self):
        res = self.client.post('/api/v1/procurement/orders/', {
            'supplier_id': str(self.supplier.id),
            'po_number': 'PO-PEND-001',
            'status': 'SUBMITTED',
            'lines': [
                {'product_id': str(self.product_a.id), 'quantity_ordered_base': 10, 'unit_cost_base': 5}
            ]
        }, format='json')
        self.assertEqual(res.status_code, 201)
        po_id = res.data['id']

        # Edit PO and even pass status='DRAFT' — backend must preserve SUBMITTED
        upd = self.client.patch(f'/api/v1/procurement/orders/{po_id}/', {
            'status': 'DRAFT',
            'lines': [
                {'product_id': str(self.product_a.id), 'quantity_ordered_base': 25, 'unit_cost_base': 5}
            ]
        }, format='json')
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.data['status'], 'SUBMITTED')
        self.assertEqual(PurchaseOrder.objects.count(), 1)
        self.assertEqual(GoodsReceiptNote.objects.count(), 0)
        self.assertEqual(Decimal(upd.data['lines'][0]['quantity_ordered_base']), Decimal('25.00'))

    def test_approved_po_edit_preserves_status_syncs_stock_and_no_duplicates(self):
        # Create and approve PO
        res = self.client.post('/api/v1/procurement/orders/', {
            'supplier_id': str(self.supplier.id),
            'po_number': 'PO-APPR-001',
            'status': 'SUBMITTED',
            'lines': [
                {'product_id': str(self.product_a.id), 'quantity_ordered_base': 10, 'unit_cost_base': 5}
            ]
        }, format='json')
        po_id = res.data['id']

        app = self.client.post(f'/api/v1/procurement/orders/{po_id}/approve/', {'auto_receive': True}, format='json')
        self.assertEqual(app.status_code, 200)
        self.assertEqual(app.data['status'], 'COMPLETED')
        self.assertEqual(GoodsReceiptNote.objects.count(), 1)
        bal_a = StockBalance.objects.filter(product=self.product_a).first()
        self.assertEqual(bal_a.quantity_on_hand_base, Decimal('10.00'))

        # Edit approved PO: increase product_a to 15 and add product_b (qty 20), attempt status='SUBMITTED'
        upd = self.client.patch(f'/api/v1/procurement/orders/{po_id}/', {
            'status': 'SUBMITTED',
            'lines': [
                {'product_id': str(self.product_a.id), 'quantity_ordered_base': 15, 'unit_cost_base': 5},
                {'product_id': str(self.product_b.id), 'quantity_ordered_base': 20, 'unit_cost_base': 8},
            ]
        }, format='json')
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.data['status'], 'COMPLETED')
        self.assertEqual(PurchaseOrder.objects.count(), 1)
        self.assertEqual(GoodsReceiptNote.objects.count(), 1)

        bal_a.refresh_from_db()
        bal_b = StockBalance.objects.filter(product=self.product_b).first()
        self.assertEqual(bal_a.quantity_on_hand_base, Decimal('15.00'))
        self.assertIsNotNone(bal_b)
        self.assertEqual(bal_b.quantity_on_hand_base, Decimal('20.00'))
        self.assertEqual(Product.objects.count(), 2)

    def test_grn_line_removal_reverses_stock_and_no_product_duplication(self):
        # Create GRN with 2 lines (including case-insensitive brand match for product_a)
        res = self.client.post('/api/v1/procurement/receipts/', {
            'supplier_id': str(self.supplier.id),
            'grn_number': 'RCV-EDIT-01',
            'lines': [
                {'product_name': '  paracetamol 500mg ', 'batch_number': 'BAT-01', 'quantity_received_base': 20, 'unit_cost_base': 5},
                {'product_id': str(self.product_b.id), 'batch_number': 'BAT-01', 'quantity_received_base': 30, 'unit_cost_base': 8},
            ]
        }, format='json')
        self.assertEqual(res.status_code, 201)
        self.assertEqual(Product.objects.count(), 2)  # Matched existing product_a without duplicating

        # Edit same GRN: remove product_b, update product_a to 25
        res2 = self.client.post('/api/v1/procurement/receipts/', {
            'supplier_id': str(self.supplier.id),
            'grn_number': 'RCV-EDIT-01',
            'lines': [
                {'product_id': str(self.product_a.id), 'batch_number': 'BAT-01', 'quantity_received_base': 25, 'unit_cost_base': 5},
            ]
        }, format='json')
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(GoodsReceiptNote.objects.count(), 1)

        bal_a = StockBalance.objects.get(product=self.product_a)
        bal_b = StockBalance.objects.get(product=self.product_b)
        batch_b = Batch.objects.get(product=self.product_b, batch_number='BAT-01')
        self.assertEqual(bal_a.quantity_on_hand_base, Decimal('25.00'))
        self.assertEqual(bal_b.quantity_on_hand_base, Decimal('0.00'))
        self.assertEqual(batch_b.status, 'ARCHIVED')
        self.assertTrue(StockMovement.objects.filter(batch=batch_b, movement_type='PURCHASE_RETURN', reference_type='GRN_LINE_REMOVED').exists())

    def test_delete_invoice_reverses_stock_moves_to_vault_and_restores(self):
        res = self.client.post('/api/v1/procurement/orders/', {
            'supplier_id': str(self.supplier.id),
            'po_number': 'PO-DEL-001',
            'lines': [
                {'product_id': str(self.product_a.id), 'quantity_ordered_base': 10, 'unit_cost_base': 5}
            ]
        }, format='json')
        po_id = res.data['id']
        self.client.post(f'/api/v1/procurement/orders/{po_id}/approve/', {'auto_receive': True}, format='json')

        bal_a = StockBalance.objects.get(product=self.product_a)
        self.assertEqual(bal_a.quantity_on_hand_base, Decimal('10.00'))

        # Delete invoice -> stock reversed, soft-deleted to vault
        del_res = self.client.delete(f'/api/v1/procurement/orders/{po_id}/')
        self.assertEqual(del_res.status_code, 200)

        bal_a.refresh_from_db()
        self.assertEqual(bal_a.quantity_on_hand_base, Decimal('0.00'))
        batch_a = Batch.objects.get(product=self.product_a)
        self.assertEqual(batch_a.status, 'ARCHIVED')
        self.assertTrue(StockMovement.objects.filter(batch=batch_a, movement_type='PURCHASE_RETURN', reference_type='INVOICE_DELETED').exists())

        # Absent from default list, present in vault & include_deleted=true
        active_list = self.client.get('/api/v1/procurement/orders/').data
        active_ids = [o['id'] for o in (active_list.get('results', active_list) if isinstance(active_list, dict) else active_list)]
        self.assertNotIn(po_id, active_ids)

        vault_res = self.client.get('/api/v1/procurement/orders/vault/').data
        self.assertEqual(len(vault_res['purchase_orders']), 1)
        self.assertEqual(vault_res['purchase_orders'][0]['id'], po_id)

        # Restore from vault -> stock restored
        rest_res = self.client.post(f'/api/v1/procurement/orders/{po_id}/restore/')
        self.assertEqual(rest_res.status_code, 200)
        bal_a.refresh_from_db()
        batch_a.refresh_from_db()
        self.assertEqual(bal_a.quantity_on_hand_base, Decimal('10.00'))
        self.assertEqual(batch_a.status, 'ACTIVE')
        self.assertTrue(StockMovement.objects.filter(batch=batch_a, movement_type='PURCHASE_RECEIPT', reference_type='INVOICE_RESTORED').exists())

    def test_delete_product_reverses_stock_and_persists(self):
        # Receive stock for product_a
        self.client.post('/api/v1/procurement/receipts/', {
            'supplier_id': str(self.supplier.id),
            'grn_number': 'RCV-PROD-DEL',
            'lines': [
                {'product_id': str(self.product_a.id), 'batch_number': 'BAT-DEL', 'quantity_received_base': 12, 'unit_cost_base': 5},
            ]
        }, format='json')
        self.assertEqual(StockBalance.objects.filter(product=self.product_a).first().quantity_on_hand_base, Decimal('12.00'))

        # Delete product_a
        del_res = self.client.delete(f'/api/v1/catalogue/products/{self.product_a.id}/')
        self.assertEqual(del_res.status_code, 200)
        self.assertFalse(Product.objects.filter(id=self.product_a.id).exists())

        # Verify absent from catalogue API
        list_res = self.client.get('/api/v1/catalogue/products/').data
        prods = list_res.get('results', list_res) if isinstance(list_res, dict) else list_res
        self.assertNotIn(str(self.product_a.id), [p['id'] for p in prods])
