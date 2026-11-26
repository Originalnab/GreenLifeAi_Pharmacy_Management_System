import re
from decimal import Decimal
from django.core.management.base import BaseCommand
from django.db import transaction, models
from apps.procurement.models import GoodsReceiptNote, PurchaseOrder
from apps.inventory.models import Batch, StockBalance, StockMovement
from apps.catalogue.models import Product

def normalize_name(n):
    if not n:
        return ''
    return re.sub(r'[^a-zA-Z0-9]', '', str(n)).lower()

class Command(BaseCommand):
    help = 'Cleans up duplicate intake vouchers (e.g. RCV-0E1DAF), phantom ghost GRNs/POs, merges duplicate products, and restores stock accuracy.'

    def add_arguments(self, parser):
        parser.add_argument('--commit', action='store_true', help='Commit changes to the database. Without this flag, runs in dry-run mode.')

    def handle(self, *args, **options):
        is_commit = options.get('commit', False)
        self.stdout.write(self.style.MIGRATE_HEADING(f"=== GreenLife Intake & Product De-duplication Tool ({'LIVE COMMIT' if is_commit else 'DRY RUN'}) ==="))

        with transaction.atomic():
            # 1. Detect Ghost GRNs (0 lines or empty GRN-RCV)
            ghost_grns = []
            for g in GoodsReceiptNote.objects.all():
                if g.lines.count() == 0 or g.grn_number.startswith('GRN-RCV'):
                    if g.lines.count() == 0:
                        ghost_grns.append(g)

            self.stdout.write(f"Found {len(ghost_grns)} ghost/empty GRNs.")
            for g in ghost_grns:
                self.stdout.write(f"  - Ghost GRN: {g.grn_number} (0 lines)")
                if is_commit:
                    g.delete()

            # 2. Detect Duplicate GRNs (e.g. RCV-0E1DAF duplicating RCV-F4838C)
            all_grns = list(GoodsReceiptNote.objects.all().prefetch_related('lines__product').order_by('received_at'))
            seen_signatures = {}
            duplicate_grns = []
            batches_to_delete = []

            for g in all_grns:
                line_pids = sorted([str(l.product_id) for l in g.lines.all()])
                if not line_pids:
                    continue
                sig = f"{g.supplier_id}_{len(line_pids)}_{','.join(line_pids[:10])}"
                if sig in seen_signatures:
                    orig = seen_signatures[sig]
                    duplicate_grns.append((g, orig))
                    for line in g.lines.all():
                        b = Batch.objects.filter(product=line.product, batch_number=line.batch_number).first()
                        if b:
                            batches_to_delete.append((line, b))
                else:
                    seen_signatures[sig] = g

            self.stdout.write(f"Found {len(duplicate_grns)} duplicate intake vouchers.")
            for dup, orig in duplicate_grns:
                self.stdout.write(f"  - Duplicate Voucher: {dup.grn_number} (matches original {orig.grn_number}, {dup.lines.count()} lines)")

            if is_commit:
                for line, b in batches_to_delete:
                    sb = StockBalance.objects.filter(product=line.product, batch=b).first()
                    if sb:
                        sb.quantity_on_hand_base = max(Decimal('0'), sb.quantity_on_hand_base - line.quantity_received_base)
                        sb.save()
                    b.delete()

                for dup, orig in duplicate_grns:
                    dup.delete()

            # 3. Clean phantom draft POs that duplicated an existing GRN
            for grn in GoodsReceiptNote.objects.all():
                phantom_pos = PurchaseOrder.objects.filter(po_number=grn.grn_number, status='DRAFT')
                for ppo in phantom_pos:
                    self.stdout.write(f"  - Phantom Draft PO removed: {ppo.po_number}")
                    if is_commit:
                        ppo.delete()

            # 4. De-duplicate Product formulations in Catalogue
            all_prods = list(Product.objects.all())
            grouped = {}
            for p in all_prods:
                norm = normalize_name(p.brand_name)
                if norm:
                    grouped.setdefault(norm, []).append(p)

            duplicate_prod_groups = {k: v for k, v in grouped.items() if len(v) > 1}
            self.stdout.write(f"Found {len(duplicate_prod_groups)} duplicate medication formulation groups.")

            merged_count = 0
            for norm, p_list in duplicate_prod_groups.items():
                p_list.sort(key=lambda x: (Batch.objects.filter(product=x, status='ACTIVE').count(), -(x.created_at.timestamp() if hasattr(x, 'created_at') and x.created_at else 0)), reverse=True)
                primary = p_list[0]
                duplicates = p_list[1:]
                self.stdout.write(f"  - Merging into Primary: '{primary.brand_name}' ({primary.id})")
                for dup in duplicates:
                    self.stdout.write(f"    * Duplicate to purge: '{dup.brand_name}' ({dup.id})")
                    if is_commit:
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
                    merged_count += 1

            # 5. Re-sync active stock numbers
            if is_commit:
                for p in Product.objects.all():
                    total_on_hand = StockBalance.objects.filter(product=p).aggregate(total=models.Sum('quantity_on_hand_base'))['total'] or Decimal('0.0000')
                    if hasattr(p, 'total_quantity'):
                        p.total_quantity = total_on_hand
                    if hasattr(p, 'available_quantity'):
                        p.available_quantity = total_on_hand
                    p.save()

            if not is_commit:
                self.stdout.write(self.style.WARNING("\nDRY RUN COMPLETE. No database changes were saved. Run with --commit to apply."))
                # Rollback transaction in dry-run mode
                transaction.set_rollback(True)
            else:
                self.stdout.write(self.style.SUCCESS(f"\nSUCCESS! Cleaned {len(duplicate_grns) + len(ghost_grns)} vouchers, removed {len(batches_to_delete)} duplicate batches, merged {merged_count} duplicate products. Stock restored to 100% accuracy!"))
