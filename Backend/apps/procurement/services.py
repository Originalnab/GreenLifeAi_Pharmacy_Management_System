import uuid
from decimal import Decimal
from datetime import date, timedelta
from django.db import transaction
from .models import GoodsReceiptNote, GoodsReceiptLine, PurchaseOrder
from apps.inventory.models import Batch, StockBalance, StockMovement
from apps.catalogue.models import Product, Category, DosageForm
from apps.catalogue.services import MultiUnitPricingEngine
from apps.audit.services import log_audit_event

class GRNProcessingEngine:
    """Processes Goods Receipt Notes into physical inventory batches atomically with high performance for up to 500+ items."""

    @classmethod
    @transaction.atomic
    def post_grn(cls, grn: GoodsReceiptNote, lines_data: list, actor):
        """
        Creates receipt lines, initializes batches, increments stock balances,
        and logs warehouse inward stock movements efficiently using pre-indexed lookups.
        """
        total_amount = Decimal('0.0000')

        # 1. Pre-index existing products to avoid 500+ individual DB hits
        import re
        def normalize_name(n):
            if not n:
                return ''
            return re.sub(r'[^a-zA-Z0-9]', '', str(n)).lower()

        all_prods = list(Product.objects.all())
        prod_by_id = {str(p.id): p for p in all_prods}
        prod_by_code = {p.product_code.lower(): p for p in all_prods if p.product_code}
        prod_by_barcode = {p.barcode.lower(): p for p in all_prods if p.barcode}
        prod_by_name = {p.brand_name.strip().lower(): p for p in all_prods if p.brand_name}
        prod_by_norm = {normalize_name(p.brand_name): p for p in all_prods if p.brand_name}

        # 2. Pre-index existing batches for this branch
        branch = grn.branch
        all_batches = list(Batch.objects.filter(branch=branch).select_related('product'))
        batch_lookup = {(str(b.product_id), b.batch_number.strip().lower()): b for b in all_batches}

        # 3. Pre-index existing balances for this branch
        all_balances = list(StockBalance.objects.filter(branch=branch))
        balance_lookup = {(str(sb.product_id), str(sb.batch_id)): sb for sb in all_balances}

        # 4. Check existing lines on THIS GRN for idempotent updates
        existing_grn_lines = {
            (str(l.product_id), l.batch_number.strip().lower()): l 
            for l in grn.lines.all()
        }

        # Shared default Category & DosageForm (loaded once)
        default_cat = None
        default_df = None

        supp_name = grn.supplier.name if (grn.supplier and hasattr(grn.supplier, 'name')) else "Direct Intake / Internal"

        processed_line_keys = set()
        affected_product_ids = set()

        for line_data in lines_data:
            qty_val = line_data.get('quantity_received_base') or line_data.get('qty') or 1
            cost_val = line_data.get('unit_cost_base') or line_data.get('unitCost') or 0
            qty_rcv = Decimal(str(qty_val))
            unit_cost = Decimal(str(cost_val))
            line_total = qty_rcv * unit_cost
            total_amount += line_total

            # Multi-Vector Product Resolution cascade:
            # 1. ID -> 2. Code -> 3. Barcode -> 4. Exact Name -> 5. Normalized Name
            raw_pid = line_data.get('product_id') or line_data.get('productId')
            product = None
            if raw_pid:
                s_pid = str(raw_pid).strip()
                product = prod_by_id.get(s_pid) or prod_by_code.get(s_pid.lower()) or prod_by_barcode.get(s_pid.lower()) or prod_by_name.get(s_pid.lower()) or prod_by_norm.get(normalize_name(s_pid))

            prod_name = line_data.get('product_name') or line_data.get('brand_name') or line_data.get('newBrandName')
            if not product and prod_name:
                product = prod_by_name.get(str(prod_name).strip().lower()) or prod_by_norm.get(normalize_name(prod_name))

            barcode = line_data.get('barcode')
            if not product and barcode:
                product = prod_by_barcode.get(str(barcode).strip().lower())

            # Dynamic on-the-fly product creation ONLY if completely absent across all vectors
            if not product:
                if not default_cat:
                    default_cat = Category.objects.first() or Category.objects.create(code='GEN', name='General Pharmaceuticals')
                if not default_df:
                    default_df = DosageForm.objects.first() or DosageForm.objects.create(code='TAB', name='Tablet', default_base_unit='Tablet')

                disp_unit = line_data.get('unit_type') or line_data.get('baseUnit') or 'Piece'
                sp_val = line_data.get('selling_price') or line_data.get('sellingPrice') or (unit_cost * Decimal('1.35'))
                selling_price = Decimal(str(sp_val))
                p_code = f"MED-{uuid.uuid4().hex[:6].upper()}"
                b_name = (prod_name or f"Medication {p_code}").strip()

                product = Product.objects.create(
                    branch=branch,
                    product_code=p_code,
                    brand_name=b_name,
                    generic_name=b_name,
                    category=default_cat,
                    dosage_form=default_df,
                    base_dispensing_unit=disp_unit,
                    cost_price_base=unit_cost,
                    selling_price_base=selling_price,
                    reorder_level_base=Decimal('50.00'),
                    maximum_stock_base=Decimal('1000.00'),
                    is_active=True
                )
                try:
                    MultiUnitPricingEngine.sync_packaging_units(product)
                except Exception:
                    pass

                # Cache newly created product
                prod_by_id[str(product.id)] = product
                prod_by_code[p_code.lower()] = product
                prod_by_name[b_name.lower()] = product
                prod_by_norm[normalize_name(b_name)] = product

            # Safe Batch Number
            batch_num = str(line_data.get('batch_number') or f"B-{uuid.uuid4().hex[:6].upper()}").strip()

            # Parse Expiry Date
            exp_date_raw = line_data.get('expiry_date') or line_data.get('expDate')
            clean_exp_date = None
            if exp_date_raw:
                try:
                    clean_str = str(exp_date_raw).split('T')[0].split(' ')[0].strip()
                    parts = [int(p) for p in clean_str.split('-') if p.isdigit()]
                    if len(parts) == 3 and parts[0] > 1900 and 1 <= parts[1] <= 12 and 1 <= parts[2] <= 31:
                        clean_exp_date = date(parts[0], parts[1], parts[2])
                except Exception:
                    clean_exp_date = None
            if not clean_exp_date:
                clean_exp_date = date.today() + timedelta(days=730)

            # Check if this line already exists on this GRN (Idempotent update handling)
            line_key = (str(product.id), batch_num.lower())
            processed_line_keys.add(line_key)
            affected_product_ids.add(product.id)
            existing_line = existing_grn_lines.get(line_key)
            prev_qty = existing_line.quantity_received_base if existing_line else Decimal('0.0000')
            qty_delta = qty_rcv - prev_qty

            # 1. Create or Update Goods Receipt Line
            if existing_line:
                existing_line.quantity_received_base = qty_rcv
                existing_line.unit_cost_base = unit_cost
                existing_line.expiry_date = clean_exp_date
                existing_line.save()
            else:
                line = GoodsReceiptLine.objects.create(
                    goods_receipt_note=grn,
                    product=product,
                    batch_number=batch_num,
                    expiry_date=clean_exp_date,
                    quantity_received_base=qty_rcv,
                    unit_cost_base=unit_cost
                )
                existing_grn_lines[line_key] = line

            # 2. Get or Create Inventory Batch
            batch_key = (str(product.id), batch_num.lower())
            batch = batch_lookup.get(batch_key)
            if not batch:
                batch = Batch.objects.create(
                    branch=branch,
                    product=product,
                    batch_number=batch_num,
                    expiry_date=clean_exp_date,
                    unit_cost_base=unit_cost,
                    initial_quantity_base=qty_rcv,
                    storage_location=grn.storage_location,
                    status='ACTIVE'
                )
                batch_lookup[batch_key] = batch
            else:
                batch.initial_quantity_base = max(Decimal('0'), batch.initial_quantity_base + qty_delta)
                batch.expiry_date = clean_exp_date
                batch.unit_cost_base = unit_cost
                batch.status = 'ACTIVE'
                batch.save()

            # 3. Update or Create Stock Balance
            balance_key = (str(product.id), str(batch.id))
            balance = balance_lookup.get(balance_key)
            if not balance:
                balance = StockBalance.objects.create(
                    branch=branch,
                    product=product,
                    batch=batch,
                    quantity_on_hand_base=qty_rcv
                )
                balance_lookup[balance_key] = balance
            else:
                balance.quantity_on_hand_base = max(Decimal('0'), balance.quantity_on_hand_base + qty_delta)
                balance.save()

            # 4. Log Stock Movement only if there is a delta
            if qty_delta != Decimal('0.0000'):
                StockMovement.objects.create(
                    branch=branch,
                    batch=batch,
                    movement_type='PURCHASE_RECEIPT' if qty_delta > 0 else 'STOCK_ADJUSTMENT',
                    quantity_change_base=qty_delta,
                    balance_after_base=balance.quantity_on_hand_base,
                    reference_type='GRN',
                    reference_id=grn.id,
                    unit_cost_snapshot=unit_cost,
                    total_cost_snapshot=qty_delta * unit_cost,
                    performed_by=actor,
                    notes=f"GRN: {grn.grn_number} from {supp_name} (Delta: {qty_delta})"
                )

        # 5. Handle DELETED Lines (lines previously on this GRN that were removed during edit)
        for old_key, old_line in existing_grn_lines.items():
            if old_key not in processed_line_keys:
                rev_qty = old_line.quantity_received_base
                old_prod = old_line.product
                affected_product_ids.add(old_prod.id)

                # Reverse StockBalance
                old_batch_key = (str(old_prod.id), old_line.batch_number.strip().lower())
                b = batch_lookup.get(old_batch_key) or Batch.objects.filter(branch=branch, product=old_prod, batch_number=old_line.batch_number).first()
                if b:
                    sb = balance_lookup.get((str(old_prod.id), str(b.id))) or StockBalance.objects.filter(branch=branch, product=old_prod, batch=b).first()
                    if sb:
                        sb.quantity_on_hand_base = max(Decimal('0.0000'), sb.quantity_on_hand_base - rev_qty)
                        sb.save()

                    # Audit stock movement
                    StockMovement.objects.create(
                        branch=branch,
                        batch=b,
                        movement_type='PURCHASE_RETURN',
                        quantity_change_base=-rev_qty,
                        balance_after_base=sb.quantity_on_hand_base if sb else Decimal('0.0000'),
                        reference_type='GRN_LINE_REMOVED',
                        reference_id=grn.id,
                        unit_cost_snapshot=old_line.unit_cost_base,
                        total_cost_snapshot=rev_qty * old_line.unit_cost_base,
                        performed_by=actor,
                        notes=f"Item {old_prod.brand_name} removed during invoice edit on {grn.grn_number}"
                    )

                    # Archive batch if depleted
                    if sb and sb.quantity_on_hand_base <= Decimal('0.0000'):
                        b.status = 'ARCHIVED'
                        b.save()

                # Delete the GRN line
                old_line.delete()

        # Update GRN total
        grn.total_invoice_amount = total_amount
        grn.save()

        # If linked to a PO, only upgrade status if not already APPROVED/COMPLETED/CANCELLED
        if grn.purchase_order and grn.purchase_order.status not in ('APPROVED', 'COMPLETED', 'CANCELLED'):
            grn.purchase_order.status = 'COMPLETED'
            grn.purchase_order.save()

        # Audit Event
        log_audit_event(
            module='procurement',
            action_type='GRN_POSTED',
            target_identifier=grn.grn_number,
            description=f"Received GRN {grn.grn_number} ({len(lines_data)} items) with total value {total_amount}",
            actor=actor,
            branch=grn.branch
        )

        return grn
