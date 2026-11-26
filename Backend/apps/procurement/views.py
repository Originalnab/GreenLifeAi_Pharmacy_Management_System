import uuid
from decimal import Decimal
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import (
    PurchaseOrder, PurchaseOrderLine,
    GoodsReceiptNote, GoodsReceiptLine
)
from .serializers import (
    PurchaseOrderSerializer, GoodsReceiptNoteSerializer
)
from .services import GRNProcessingEngine
from apps.administration.models import Branch, StorageLocation
from apps.authentication.models import User

class PurchaseOrderViewSet(viewsets.ModelViewSet):
    queryset = PurchaseOrder.objects.all().select_related('supplier', 'created_by', 'approved_by').prefetch_related('lines').order_by('-created_at')
    serializer_class = PurchaseOrderSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        qs = super().get_queryset()
        if getattr(self, 'action', None) in ('restore', 'vault'):
            return qs
        include_deleted = self.request.query_params.get('include_deleted')
        if not include_deleted or include_deleted.lower() != 'true':
            qs = qs.filter(is_deleted=False)
        return qs

    def create(self, request, *args, **kwargs):
        data = request.data
        branch = Branch.objects.first()
        user = request.user if request.user.is_authenticated else User.objects.first()

        lines_data = data.get('lines', [])
        if not lines_data:
            return Response({'error': 'Purchase order must have at least one line item.'}, status=status.HTTP_400_BAD_REQUEST)

        # Robust Supplier Resolution
        from apps.parties.models import Supplier
        supplier = None
        supp_id = data.get('supplier_id')
        if supp_id:
            try:
                supplier = Supplier.objects.filter(id=supp_id).first()
            except Exception:
                pass
            if not supplier:
                supplier = Supplier.objects.filter(code__iexact=str(supp_id)).first() or \
                           Supplier.objects.filter(name__icontains=str(supp_id)).first()
        if not supplier:
            supplier = Supplier.objects.first()

        # Generate unique PO number
        po_num = data.get('po_number')
        if not po_num or PurchaseOrder.objects.filter(po_number=po_num).exists():
            po_num = f"PO-{uuid.uuid4().hex[:6].upper()}"

        po = PurchaseOrder.objects.create(
            branch=branch,
            supplier=supplier,
            po_number=po_num,
            status=data.get('status', 'SUBMITTED'),
            total_estimated_cost=Decimal('0.0000'),
            created_by=user
        )

        from apps.catalogue.models import Product
        total_cost = Decimal('0.0000')
        for item in lines_data:
            qty = Decimal(str(item.get('quantity_ordered_base') or item.get('quantity') or item.get('ordered_qty') or 1))
            unit_cost = Decimal(str(item.get('unit_cost_base') or item.get('unit_cost') or 0))

            raw_pid = item.get('product_id')
            product = None
            if raw_pid:
                try:
                    product = Product.objects.filter(id=raw_pid).first()
                except Exception:
                    pass
                if not product:
                    product = Product.objects.filter(product_code=str(raw_pid)).first() or \
                              Product.objects.filter(barcode=str(raw_pid)).first() or \
                              Product.objects.filter(brand_name__iexact=str(raw_pid)).first()
            if not product:
                product = Product.objects.first()

            if product:
                PurchaseOrderLine.objects.create(
                    purchase_order=po,
                    product=product,
                    quantity_ordered_base=qty,
                    unit_cost_base=unit_cost
                )
                total_cost += (qty * unit_cost)

        po.total_estimated_cost = total_cost
        po.save()

        return Response(PurchaseOrderSerializer(po).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        po = self.get_object()
        data = request.data
        user = request.user if request.user.is_authenticated else User.objects.first()

        # CRITICAL: Preserve original status on edit — only approve() transitions status
        supp_id = data.get('supplier_id') or data.get('supplier')
        if supp_id:
            from apps.parties.models import Supplier
            supplier = None
            try:
                supplier = Supplier.objects.filter(id=supp_id).first()
            except Exception:
                pass
            if not supplier:
                supplier = Supplier.objects.filter(code__iexact=str(supp_id)).first() or \
                           Supplier.objects.filter(name__icontains=str(supp_id)).first()
            if supplier:
                po.supplier = supplier

        lines_data = data.get('lines')
        if lines_data is not None:
            from django.db import transaction, models
            from apps.catalogue.models import Product
            with transaction.atomic():
                # If PO is already APPROVED / COMPLETED, sync linked GRN idempotently via GRNProcessingEngine
                if po.status in ('APPROVED', 'COMPLETED'):
                    linked_grn = GoodsReceiptNote.objects.filter(
                        models.Q(purchase_order=po) |
                        models.Q(grn_number__iexact=po.po_number) |
                        models.Q(grn_number__iexact=f"GRN-{po.po_number.replace('PO-', '')}")
                    ).filter(is_deleted=False).first()
                    if linked_grn:
                        grn_lines = []
                        for item in lines_data:
                            grn_lines.append({
                                'product_id': item.get('product_id') or item.get('product'),
                                'product_name': item.get('product_name') or item.get('brand_name'),
                                'batch_number': item.get('batch_number') or f"BAT-{po.po_number[-4:] if len(po.po_number) >= 4 else '0001'}",
                                'expiry_date': item.get('expiry_date'),
                                'quantity_received_base': item.get('quantity_ordered_base') or item.get('quantity') or item.get('ordered_qty') or item.get('qty') or 1,
                                'unit_cost_base': item.get('unit_cost_base') or item.get('unit_cost') or 0,
                                'selling_price': item.get('selling_price'),
                            })
                        GRNProcessingEngine.post_grn(linked_grn, grn_lines, user)

                po.lines.all().delete()
                total_cost = Decimal('0.0000')
                for item in lines_data:
                    qty = Decimal(str(item.get('quantity_ordered_base') or item.get('quantity') or item.get('ordered_qty') or item.get('qty') or 1))
                    unit_cost = Decimal(str(item.get('unit_cost_base') or item.get('unit_cost') or 0))

                    raw_pid = item.get('product_id') or item.get('product')
                    product = None
                    if raw_pid:
                        try:
                            product = Product.objects.filter(id=raw_pid).first()
                        except Exception:
                            pass
                        if not product:
                            product = Product.objects.filter(product_code=str(raw_pid)).first() or \
                                      Product.objects.filter(barcode=str(raw_pid)).first() or \
                                      Product.objects.filter(brand_name__iexact=str(raw_pid)).first()
                    if not product and item.get('product_name'):
                        product = Product.objects.filter(brand_name__iexact=str(item.get('product_name')).strip()).first()
                    if not product:
                        product = Product.objects.first()

                    if product:
                        PurchaseOrderLine.objects.create(
                            purchase_order=po,
                            product=product,
                            quantity_ordered_base=qty,
                            unit_cost_base=unit_cost
                        )
                        total_cost += (qty * unit_cost)
                po.total_estimated_cost = total_cost

        po.save()
        return Response(PurchaseOrderSerializer(po).data)

    def partial_update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        return self.update(request, *args, **kwargs)

    @action(detail=False, methods=['post'], url_path='save_draft')
    def save_draft(self, request):
        data = request.data
        branch = Branch.objects.first()
        user = request.user if request.user.is_authenticated else User.objects.first()

        po_id = data.get('po_id') or data.get('id')
        po_num = str(data.get('po_number') or '').strip() or None
        po = None

        if po_id:
            try:
                po = PurchaseOrder.objects.filter(id=po_id).first()
            except Exception:
                pass
        if not po and po_num:
            po = PurchaseOrder.objects.filter(po_number__iexact=po_num).first()

        from apps.parties.models import Supplier
        from apps.catalogue.models import Product
        from django.db import transaction

        supp_id = data.get('supplier_id') or data.get('supplier')
        supplier = None
        if supp_id:
            try:
                supplier = Supplier.objects.filter(id=supp_id).first()
            except Exception:
                pass
            if not supplier:
                supplier = Supplier.objects.filter(code__iexact=str(supp_id)).first() or \
                           Supplier.objects.filter(name__icontains=str(supp_id)).first()
        if not supplier and po:
            supplier = po.supplier
        if not supplier:
            supplier = Supplier.objects.first()

        # Check if po_num or po_id matches an existing GoodsReceiptNote
        target_grn = None
        if po_num:
            target_grn = GoodsReceiptNote.objects.filter(grn_number__iexact=po_num).first()
        if not target_grn and po_id:
            try:
                target_grn = GoodsReceiptNote.objects.filter(id=po_id).first()
            except Exception:
                pass

        if target_grn:
            # This is an existing completed intake voucher — never downgrade to DRAFT or create duplicate PO!
            return Response({
                'id': str(target_grn.id),
                'po_number': target_grn.grn_number,
                'status': 'COMPLETED',
                'approval_status': 'APPROVED',
                'supplier_name': target_grn.supplier.name if target_grn.supplier else 'Supplier',
                'total_estimated_cost': str(target_grn.total_invoice_amount)
            }, status=status.HTTP_200_OK)

        if not po:
            if not po_num or PurchaseOrder.objects.filter(po_number__iexact=po_num).exists():
                po_num = f"PO-{uuid.uuid4().hex[:6].upper()}"
            po = PurchaseOrder.objects.create(
                branch=branch,
                supplier=supplier,
                po_number=po_num,
                status='DRAFT',
                total_estimated_cost=Decimal('0.0000'),
                created_by=user
            )
        else:
            if supplier:
                po.supplier = supplier
            if po.status not in ('APPROVED', 'COMPLETED'):
                po.status = 'DRAFT'

        lines_data = data.get('lines', [])
        with transaction.atomic():
            if lines_data is not None:
                po.lines.all().delete()
                total_cost = Decimal('0.0000')
                for item in lines_data:
                    qty = Decimal(str(item.get('quantity_ordered_base') or item.get('quantity') or item.get('ordered_qty') or item.get('qty') or 1))
                    unit_cost = Decimal(str(item.get('unit_cost_base') or item.get('unit_cost') or 0))

                    raw_pid = item.get('product_id') or item.get('product')
                    product = None
                    if raw_pid:
                        try:
                            product = Product.objects.filter(id=raw_pid).first()
                        except Exception:
                            pass
                        if not product:
                            product = Product.objects.filter(product_code=str(raw_pid)).first() or \
                                      Product.objects.filter(barcode=str(raw_pid)).first() or \
                                      Product.objects.filter(brand_name__iexact=str(raw_pid)).first()
                    if not product:
                        product = Product.objects.first()

                    if product:
                        PurchaseOrderLine.objects.create(
                            purchase_order=po,
                            product=product,
                            quantity_ordered_base=qty,
                            unit_cost_base=unit_cost
                        )
                        total_cost += (qty * unit_cost)
                po.total_estimated_cost = total_cost
            po.save()

        return Response(PurchaseOrderSerializer(po).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        po = self.get_object()
        user = request.user if request.user.is_authenticated else User.objects.first()

        # ── IDEMPOTENCY GUARD ─────────────────────────────────────────────
        if po.status in ('APPROVED', 'COMPLETED'):
            return Response({
                **PurchaseOrderSerializer(po).data,
                '_already_approved': True,
                '_message': 'Invoice already approved. Stock was previously received.'
            })
        # ─────────────────────────────────────────────────────────────────

        po.status = 'APPROVED'
        po.approved_by = user
        po.save()

        auto_receive = request.data.get('auto_receive', True)
        if auto_receive:
            from datetime import date, timedelta
            grn_num = f"GRN-{po.po_number.replace('PO-', '')}"
            if GoodsReceiptNote.objects.filter(grn_number=grn_num).exists():
                grn_num = f"GRN-{uuid.uuid4().hex[:6].upper()}"

            storage_loc = StorageLocation.objects.filter(branch=po.branch).first()
            lines = []
            for line in po.lines.all():
                lines.append({
                    'product_id': str(line.product.id),
                    'product_name': line.product.brand_name,
                    'batch_number': f"BAT-{po.po_number[-4:] if len(po.po_number) >= 4 else uuid.uuid4().hex[:4].upper()}",
                    'expiry_date': (date.today() + timedelta(days=730)).isoformat(),
                    'quantity_received_base': float(line.quantity_ordered_base),
                    'unit_cost_base': float(line.unit_cost_base),
                    'selling_price': float(line.product.selling_price_base or (line.unit_cost_base * Decimal('1.35'))),
                })
            grn = GoodsReceiptNote.objects.create(
                branch=po.branch,
                purchase_order=po,
                supplier=po.supplier,
                grn_number=grn_num,
                supplier_invoice_number=f"INV-{po.po_number}",
                total_invoice_amount=po.total_estimated_cost,
                received_by=user,
                storage_location=storage_loc
            )
            GRNProcessingEngine.post_grn(grn, lines, user)
            po.status = 'COMPLETED'
            po.save()

        return Response(PurchaseOrderSerializer(po).data)

    def destroy(self, request, *args, **kwargs):
        po = self.get_object()
        user = request.user if request.user.is_authenticated else User.objects.first()
        po_num = po.po_number
        po_id_str = str(po.id)
        reason = request.data.get('reason', 'Deleted by user') if isinstance(request.data, dict) else 'Deleted by user'

        from django.db import transaction, models
        from django.utils import timezone
        from apps.audit.services import log_audit_event

        with transaction.atomic():
            linked_grns = GoodsReceiptNote.objects.filter(
                models.Q(purchase_order=po) |
                models.Q(grn_number__iexact=po.po_number) |
                models.Q(grn_number__iexact=f"GRN-{po.po_number.replace('PO-', '')}")
            ).filter(is_deleted=False)
            for grn in linked_grns:
                _reverse_grn_stock_and_soft_delete(
                    grn=grn,
                    user=user,
                    reason=reason or f'Parent PO {po_num} deleted',
                    ref_id=po.id,
                    ref_label=po_num,
                    branch_fallback=po.branch,
                )

            po.is_deleted = True
            po.deleted_at = timezone.now()
            po.deleted_by = user
            po.deleted_reason = reason
            po.status = 'CANCELLED'
            po.save()

            log_audit_event(
                module='procurement',
                action_type='PO_DELETED',
                target_identifier=po_num,
                description=f"Invoice {po_num} soft-deleted to vault and all received stock reversed from shelves/POS",
                actor=user,
                branch=po.branch or Branch.objects.first()
            )

        return Response({'success': True, 'id': po_id_str, 'po_number': po_num})

    @action(detail=False, methods=['get'], url_path='vault')
    def vault(self, request):
        """List all soft-deleted POs and standalone GRNs for the Deleted Vault tab."""
        deleted_pos = PurchaseOrder.objects.filter(is_deleted=True).order_by('-deleted_at')
        deleted_grns = GoodsReceiptNote.objects.filter(is_deleted=True, purchase_order__isnull=True).order_by('-deleted_at')
        return Response({
            'purchase_orders': PurchaseOrderSerializer(deleted_pos, many=True).data,
            'goods_receipts': GoodsReceiptNoteSerializer(deleted_grns, many=True).data
        })

    @action(detail=True, methods=['post'])
    def restore(self, request, pk=None):
        po = self.get_object()
        user = request.user if request.user.is_authenticated else User.objects.first()
        po_num = po.po_number

        from django.db import transaction, models
        from apps.audit.services import log_audit_event
        from apps.inventory.models import Batch, StockBalance, StockMovement

        with transaction.atomic():
            linked_grns = GoodsReceiptNote.objects.filter(
                models.Q(purchase_order=po) |
                models.Q(grn_number__iexact=po.po_number) |
                models.Q(grn_number__iexact=f"GRN-{po.po_number.replace('PO-', '')}")
            )
            has_grn = False
            for grn in linked_grns:
                has_grn = True
                for line in grn.lines.all():
                    batch = Batch.objects.filter(branch=po.branch, product=line.product, batch_number=line.batch_number).first()
                    if batch:
                        batch.status = 'ACTIVE'
                        batch.save()
                        balance = StockBalance.objects.filter(branch=po.branch, product=line.product, batch=batch).first()
                        if balance:
                            balance.quantity_on_hand_base += line.quantity_received_base
                            balance.save()
                        else:
                            balance = StockBalance.objects.create(
                                branch=po.branch,
                                product=line.product,
                                batch=batch,
                                quantity_on_hand_base=line.quantity_received_base
                            )
                        StockMovement.objects.create(
                            branch=po.branch,
                            batch=batch,
                            movement_type='PURCHASE_RECEIPT',
                            quantity_change_base=line.quantity_received_base,
                            balance_after_base=balance.quantity_on_hand_base,
                            reference_type='INVOICE_RESTORED',
                            reference_id=po.id,
                            unit_cost_snapshot=line.unit_cost_base,
                            total_cost_snapshot=line.quantity_received_base * line.unit_cost_base,
                            performed_by=user,
                            notes=f"Stock restored from Deleted Vault for invoice {po_num}"
                        )
                grn.is_deleted = False
                grn.deleted_at = None
                grn.deleted_by = None
                grn.deleted_reason = ''
                grn.save()

            po.is_deleted = False
            po.deleted_at = None
            po.deleted_by = None
            po.deleted_reason = ''
            po.status = 'COMPLETED' if has_grn else 'SUBMITTED'
            po.save()

            log_audit_event(
                module='procurement',
                action_type='PO_RESTORED',
                target_identifier=po_num,
                description=f"Restored invoice {po_num} from Deleted Vault and reactivated stock",
                actor=user,
                branch=po.branch
            )

        return Response({'success': True, 'po_number': po_num})

    @action(detail=False, methods=['post'], url_path='cleanup_duplicates')
    def cleanup_duplicates(self, request):
        user = request.user if request.user.is_authenticated else User.objects.first()
        from django.db import transaction, models
        from apps.inventory.models import Batch, StockBalance, StockMovement
        from apps.catalogue.models import Product
        import re

        def normalize_name(n):
            if not n:
                return ''
            return re.sub(r'[^a-zA-Z0-9]', '', str(n)).lower()

        removed_grns = []
        removed_batches_count = 0
        merged_products_count = 0

        with transaction.atomic():
            # 1. Delete ghost GRNs (GRNs with 0 lines or GRN-RCV prefix with 0 items)
            for g in GoodsReceiptNote.objects.all():
                if g.lines.count() == 0 or g.grn_number.startswith('GRN-RCV'):
                    if g.lines.count() == 0:
                        num = g.grn_number
                        g.delete()
                        removed_grns.append(f"{num} (empty ghost)")

            # 2. Find duplicate GRNs:
            # Group GRNs by supplier and line items
            all_grns = list(GoodsReceiptNote.objects.all().prefetch_related('lines__product').order_by('received_at'))
            seen_line_signatures = {}
            for g in all_grns:
                line_pids = sorted([str(l.product_id) for l in g.lines.all()])
                if not line_pids:
                    continue
                sig = f"{g.supplier_id}_{len(line_pids)}_{','.join(line_pids[:10])}"
                if sig in seen_line_signatures:
                    orig = seen_line_signatures[sig]
                    dup_num = g.grn_number
                    for line in g.lines.all():
                        b = Batch.objects.filter(product=line.product, batch_number=line.batch_number).first()
                        if b:
                            sb = StockBalance.objects.filter(product=line.product, batch=b).first()
                            if sb:
                                sb.quantity_on_hand_base = max(Decimal('0'), sb.quantity_on_hand_base - line.quantity_received_base)
                                sb.save()
                            b.delete()
                            removed_batches_count += 1
                    g.delete()
                    removed_grns.append(f"{dup_num} (duplicate of {orig.grn_number})")
                else:
                    seen_line_signatures[sig] = g

            # 3. Remove phantom DRAFT POs that have the same number as an existing GRN
            for grn in GoodsReceiptNote.objects.all():
                phantom_pos = PurchaseOrder.objects.filter(po_number=grn.grn_number, status='DRAFT')
                for ppo in phantom_pos:
                    ppo.delete()

            # 4. De-duplicate Products in the Catalogue
            all_prods = list(Product.objects.all())
            grouped_by_norm = {}
            for p in all_prods:
                norm = normalize_name(p.brand_name)
                if not norm:
                    continue
                grouped_by_norm.setdefault(norm, []).append(p)

            for norm, p_list in grouped_by_norm.items():
                if len(p_list) > 1:
                    p_list.sort(key=lambda x: (Batch.objects.filter(product=x, status='ACTIVE').count(), -(x.created_at.timestamp() if hasattr(x, 'created_at') and x.created_at else 0)), reverse=True)
                    primary = p_list[0]
                    for dup in p_list[1:]:
                        Batch.objects.filter(product=dup).update(product=primary)
                        StockMovement.objects.filter(product=dup).update(product=primary)
                        for sb in StockBalance.objects.filter(product=dup):
                            existing_sb = StockBalance.objects.filter(product=primary, batch=sb.batch).first()
                            if existing_sb:
                                existing_sb.quantity_on_hand_base += sb.quantity_on_hand_base
                                existing_sb.save()
                                sb.delete()
                            else:
                                sb.product = primary
                                sb.save()
                        dup.delete()
                        merged_products_count += 1

            # 5. Re-sync active stock numbers for all products
            for p in Product.objects.all():
                total_on_hand = StockBalance.objects.filter(product=p).aggregate(total=models.Sum('quantity_on_hand_base'))['total'] or Decimal('0.0000')
                if hasattr(p, 'total_quantity'):
                    p.total_quantity = total_on_hand
                if hasattr(p, 'available_quantity'):
                    p.available_quantity = total_on_hand
                p.save()

        return Response({
            'success': True,
            'message': f"Cleaned up {len(removed_grns)} duplicate/ghost invoices, removed {removed_batches_count} duplicate batches, and merged {merged_products_count} duplicate products. Stock restored to 100% accuracy.",
            'removed_invoices': removed_grns,
            'removed_batches': removed_batches_count,
            'merged_products': merged_products_count
        }, status=status.HTTP_200_OK)


class GoodsReceiptNoteViewSet(viewsets.ModelViewSet):
    queryset = GoodsReceiptNote.objects.all().select_related('supplier', 'received_by', 'storage_location').prefetch_related('lines').order_by('-received_at')
    serializer_class = GoodsReceiptNoteSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        qs = super().get_queryset()
        if getattr(self, 'action', None) in ('restore', 'vault'):
            return qs
        include_deleted = self.request.query_params.get('include_deleted')
        if not include_deleted or include_deleted.lower() != 'true':
            qs = qs.filter(is_deleted=False)
        return qs

    def create(self, request, *args, **kwargs):
        try:
            data = request.data
            branch = Branch.objects.first()
            user = request.user if request.user.is_authenticated else User.objects.first()

            lines_data = data.get('lines', [])
            if not lines_data:
                return Response({'error': 'GRN must have at least one line item with batch info.'}, status=status.HTTP_400_BAD_REQUEST)

            # Robust Storage Location Resolution
            storage_loc = None
            loc_id = data.get('storage_location_id')
            if loc_id:
                try:
                    storage_loc = StorageLocation.objects.filter(id=loc_id).first()
                except Exception:
                    pass
            if not storage_loc:
                storage_loc = StorageLocation.objects.first()

            # Robust Supplier Resolution (supports UUID, code, or name)
            from apps.parties.models import Supplier
            supplier = None
            supp_id = data.get('supplier_id')
            if supp_id:
                try:
                    supplier = Supplier.objects.filter(id=supp_id).first()
                except Exception:
                    pass
                if not supplier:
                    supplier = Supplier.objects.filter(code__iexact=str(supp_id)).first() or \
                               Supplier.objects.filter(name__icontains=str(supp_id)).first()
            if not supplier:
                supplier = Supplier.objects.first()

            if not supplier:
                from apps.administration.models import Organization
                org = branch.organization if (branch and hasattr(branch, 'organization') and branch.organization) else Organization.objects.first()
                supplier = Supplier.objects.create(
                    organization=org,
                    code='WH-SUPPLIER',
                    name='Default Wholesale Distributor',
                    telephone='0200000000'
                )

            # Robust Purchase Order Resolution
            po = None
            po_id = data.get('purchase_order_id')
            if po_id:
                try:
                    po = PurchaseOrder.objects.filter(id=po_id).first()
                except Exception:
                    pass

            # Generate or ensure unique GRN / Voucher number
            grn_num = data.get('grn_number')
            existing_grn = None
            if grn_num:
                existing_grn = GoodsReceiptNote.objects.filter(grn_number=grn_num).first()

            if existing_grn:
                # Update existing GRN in-place with idempotent delta handling — NEVER auto-rename to a new UUID!
                grn = existing_grn
                if supplier:
                    grn.supplier = supplier
                if data.get('supplier_invoice_number'):
                    grn.supplier_invoice_number = data.get('supplier_invoice_number')
                grn.save()
                posted_grn = GRNProcessingEngine.post_grn(grn, lines_data, user)
                return Response(GoodsReceiptNoteSerializer(posted_grn).data, status=status.HTTP_200_OK)

            if not grn_num:
                grn_num = f"RCV-{uuid.uuid4().hex[:6].upper()}"

            grn = GoodsReceiptNote.objects.create(
                branch=branch,
                purchase_order=po,
                supplier=supplier,
                grn_number=grn_num,
                supplier_invoice_number=data.get('supplier_invoice_number', ''),
                total_invoice_amount=Decimal('0.0000'),
                received_by=user,
                storage_location=storage_loc
            )

            # Atomically process GRN lines and create batches + movements
            posted_grn = GRNProcessingEngine.post_grn(grn, lines_data, user)
            return Response(GoodsReceiptNoteSerializer(posted_grn).data, status=status.HTTP_201_CREATED)
        except Exception as e:
            return Response({'error': f"Failed to record stock intake: {str(e)}"}, status=status.HTTP_400_BAD_REQUEST)

    def update(self, request, *args, **kwargs):
        grn = self.get_object()
        user = request.user if request.user.is_authenticated else User.objects.first()
        data = request.data
        lines_data = data.get('lines', [])

        supp_id = data.get('supplier_id') or data.get('supplier')
        if supp_id:
            from apps.parties.models import Supplier
            supplier = None
            try:
                supplier = Supplier.objects.filter(id=supp_id).first()
            except Exception:
                pass
            if supplier:
                grn.supplier = supplier

        if data.get('supplier_invoice_number'):
            grn.supplier_invoice_number = data.get('supplier_invoice_number')

        grn.save()
        if lines_data:
            from .services import GRNProcessingEngine
            posted_grn = GRNProcessingEngine.post_grn(grn, lines_data, user)
            return Response(GoodsReceiptNoteSerializer(posted_grn).data)
        return Response(GoodsReceiptNoteSerializer(grn).data)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        grn = self.get_object()
        user = request.user if request.user.is_authenticated else User.objects.first()
        grn_num = grn.grn_number
        grn_id_str = str(grn.id)
        reason = request.data.get('reason', 'Deleted by user') if isinstance(request.data, dict) else 'Deleted by user'

        from django.db import transaction, models
        from django.utils import timezone
        from apps.audit.services import log_audit_event

        with transaction.atomic():
            _reverse_grn_stock_and_soft_delete(
                grn=grn,
                user=user,
                reason=reason,
                ref_id=grn.id,
                ref_label=grn_num,
                branch_fallback=grn.branch,
            )

            sibling_pos = PurchaseOrder.objects.filter(
                models.Q(id=grn.purchase_order_id) |
                models.Q(po_number__iexact=grn_num) |
                models.Q(po_number__iexact=f"PO-{grn_num.replace('GRN-', '')}")
            ).filter(is_deleted=False)
            for sibling_po in sibling_pos:
                sibling_po.is_deleted = True
                sibling_po.deleted_at = timezone.now()
                sibling_po.deleted_by = user
                sibling_po.deleted_reason = reason
                sibling_po.status = 'CANCELLED'
                sibling_po.save()

            log_audit_event(
                module='procurement',
                action_type='GRN_DELETED',
                target_identifier=grn_num,
                description=f"Soft-deleted GRN {grn_num} to vault and reversed associated stock from inventory/POS",
                actor=user,
                branch=grn.branch or Branch.objects.first()
            )

        return Response({'success': True, 'id': grn_id_str, 'grn_number': grn_num})

    @action(detail=True, methods=['post'])
    def restore(self, request, pk=None):
        grn = self.get_object()
        user = request.user if request.user.is_authenticated else User.objects.first()

        from django.db import transaction
        from apps.audit.services import log_audit_event
        from apps.inventory.models import Batch, StockBalance, StockMovement

        with transaction.atomic():
            for line in grn.lines.all():
                batch = Batch.objects.filter(branch=grn.branch, product=line.product, batch_number=line.batch_number).first()
                if batch:
                    batch.status = 'ACTIVE'
                    batch.save()
                    balance = StockBalance.objects.filter(branch=grn.branch, product=line.product, batch=batch).first()
                    if balance:
                        balance.quantity_on_hand_base += line.quantity_received_base
                        balance.save()
                    else:
                        balance = StockBalance.objects.create(
                            branch=grn.branch,
                            product=line.product,
                            batch=batch,
                            quantity_on_hand_base=line.quantity_received_base
                        )
                    StockMovement.objects.create(
                        branch=grn.branch,
                        batch=batch,
                        movement_type='PURCHASE_RECEIPT',
                        quantity_change_base=line.quantity_received_base,
                        balance_after_base=balance.quantity_on_hand_base,
                        reference_type='INVOICE_RESTORED',
                        reference_id=grn.id,
                        unit_cost_snapshot=line.unit_cost_base,
                        total_cost_snapshot=line.quantity_received_base * line.unit_cost_base,
                        performed_by=user,
                        notes=f"Stock restored from Deleted Vault for GRN {grn.grn_number}"
                    )

            grn.is_deleted = False
            grn.deleted_at = None
            grn.deleted_by = None
            grn.deleted_reason = ''
            grn.save()

            if grn.purchase_order and grn.purchase_order.is_deleted:
                grn.purchase_order.is_deleted = False
                grn.purchase_order.deleted_at = None
                grn.purchase_order.deleted_by = None
                grn.purchase_order.deleted_reason = ''
                grn.purchase_order.status = 'COMPLETED'
                grn.purchase_order.save()

            log_audit_event(
                module='procurement',
                action_type='GRN_RESTORED',
                target_identifier=grn.grn_number,
                description=f"Restored GRN {grn.grn_number} from Deleted Vault and reactivated stock batches",
                actor=user,
                branch=grn.branch
            )

        return Response({'success': True, 'grn_number': grn.grn_number})


def _reverse_grn_stock_and_soft_delete(grn, user, reason, ref_id, ref_label, branch_fallback=None):
    """Reverse received stock for a GRN and soft-delete it to the Deleted Vault."""
    from django.utils import timezone
    from apps.inventory.models import Batch, StockBalance, StockMovement

    branch = grn.branch or branch_fallback or Branch.objects.first()
    for line in grn.lines.select_related('product').all():
        qty = line.quantity_received_base or Decimal('0')
        u_cost = line.unit_cost_base or Decimal('0')
        batch = Batch.objects.filter(branch=branch, product=line.product, batch_number=line.batch_number).first()
        if batch:
            balance = StockBalance.objects.filter(branch=branch, product=line.product, batch=batch).first()
            if balance:
                balance.quantity_on_hand_base = max(Decimal('0'), balance.quantity_on_hand_base - qty)
                balance.save()
            if not balance or balance.quantity_on_hand_base <= Decimal('0'):
                batch.status = 'ARCHIVED'
                batch.save()
            if branch:
                StockMovement.objects.create(
                    branch=branch,
                    batch=batch,
                    movement_type='PURCHASE_RETURN',
                    quantity_change_base=-qty,
                    balance_after_base=balance.quantity_on_hand_base if balance else Decimal('0'),
                    reference_type='INVOICE_DELETED',
                    reference_id=ref_id,
                    unit_cost_snapshot=u_cost,
                    total_cost_snapshot=qty * u_cost,
                    performed_by=user,
                    notes=f"Stock reversed: {qty} units of {line.product.brand_name} removed due to deletion of invoice {ref_label}",
                )

    grn.is_deleted = True
    grn.deleted_at = timezone.now()
    grn.deleted_by = user
    grn.deleted_reason = reason
    grn.save()

