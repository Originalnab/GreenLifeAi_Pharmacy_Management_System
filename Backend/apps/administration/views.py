import random
from datetime import datetime, timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework import status
from django.db.models import Q
from .models import Organization, Branch, StorageLocation
from .serializers import OrganizationSerializer, BranchSerializer, StorageLocationSerializer, CreateStaffUserSerializer
from apps.authentication.models import User, UserAuthorization, CustomRole
from apps.authentication.serializers import UserSerializer, CustomRoleSerializer
from apps.audit.services import log_audit_event

@api_view(['GET', 'PUT'])
@permission_classes([AllowAny])
def premises_profile_view(request):
    branch = Branch.objects.filter(is_central=True).first() or Branch.objects.first()
    if not branch:
        return Response({'error': 'No active branch registered'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        return Response(BranchSerializer(branch).data)

    elif request.method == 'PUT':
        serializer = BranchSerializer(branch, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            log_audit_event(
                module='administration',
                action_type='PREMISES_PROFILE_UPDATED',
                target_identifier=str(branch.id),
                description=f"Updated premises license details for branch {branch.name}",
                actor_name=request.data.get('actorName', 'Admin')
            )
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

@api_view(['GET', 'POST'])
@permission_classes([AllowAny])
def storage_locations_view(request):
    if request.method == 'GET':
        locations = StorageLocation.objects.all().order_by('code')
        return Response(StorageLocationSerializer(locations, many=True).data)

    elif request.method == 'POST':
        branch = Branch.objects.first()
        data = request.data.copy()
        if 'branch' not in data and branch:
            data['branch'] = str(branch.id)

        serializer = StorageLocationSerializer(data=data)
        if serializer.is_valid():
            loc = serializer.save()
            log_audit_event(
                module='administration',
                action_type='STORAGE_LOCATION_CREATED',
                target_identifier=str(loc.id),
                description=f"Created storage facility: {loc.name} ({loc.code})",
                actor_name=request.data.get('actorName', 'Admin')
            )
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

@api_view(['GET', 'PATCH', 'PUT', 'DELETE'])
@permission_classes([AllowAny])
def storage_location_detail_view(request, location_id):
    try:
        loc = StorageLocation.objects.get(id=location_id)
    except StorageLocation.DoesNotExist:
        return Response({'error': 'Storage location not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        return Response(StorageLocationSerializer(loc).data)

    elif request.method in ['PATCH', 'PUT']:
        serializer = StorageLocationSerializer(loc, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            log_audit_event(
                module='administration',
                action_type='STORAGE_LOCATION_UPDATED',
                target_identifier=str(loc.id),
                description=f"Updated storage facility: {loc.name} ({loc.code})",
                actor_name=request.data.get('actorName', 'Admin')
            )
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    elif request.method == 'DELETE':
        loc_name = loc.name
        loc_code = loc.code
        loc.delete()
        log_audit_event(
            module='administration',
            action_type='STORAGE_LOCATION_DELETED',
            target_identifier=str(location_id),
            description=f"Deleted storage facility: {loc_name} ({loc_code})",
            actor_name=request.data.get('actorName', 'Admin')
        )
        return Response({'success': True, 'message': 'Storage location deleted.'}, status=status.HTTP_204_NO_CONTENT)

@api_view(['GET', 'POST'])
@permission_classes([AllowAny])
def staff_users_view(request):
    if request.method == 'GET':
        search = request.query_params.get('search', '').strip()
        role = request.query_params.get('role', '').strip()

        users = User.objects.all().order_by('-created_at')

        if search:
            users = users.filter(
                Q(name__icontains=search) |
                Q(username__icontains=search) |
                Q(email__icontains=search) |
                Q(license_number__icontains=search)
            )

        if role and role != 'ALL':
            users = users.filter(role=role)

        return Response(UserSerializer(users, many=True).data)

    elif request.method == 'POST':
        branch = Branch.objects.first()
        data = request.data.copy()
        if 'branch' not in data and branch:
            data['branch'] = str(branch.id)

        serializer = CreateStaffUserSerializer(data=data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        # Use client-provided temporary password or generate one
        temp_password = request.data.get('password') or request.data.get('temporary_password')
        if not temp_password:
            random_digits = random.randint(1000, 9999)
            temp_password = f"GreenLife#{random_digits}"

        user = serializer.save(
            must_change_password=True,
            is_temporary_password=True,
            is_active=True
        )
        user.set_password(temp_password)
        user.save()

        # Create default authorization ceilings
        UserAuthorization.objects.create(
            user=user,
            max_discount_percent=100.0 if user.role == 'Super Admin' else 15.0 if user.role == 'Pharmacist' else 5.0,
            max_refund_limit=10000.0 if user.role == 'Super Admin' else 200.0,
            stock_adjustment_limit=10000.0 if user.role == 'Super Admin' else 500.0,
            can_override_price=user.role in ['Super Admin', 'Pharmacist'],
            can_view_cost_prices=user.role in ['Super Admin', 'Pharmacy Admin', 'Stock Officer'],
            can_view_profits=user.role in ['Super Admin', 'Pharmacy Admin']
        )

        admin_name = request.data.get('adminName', 'Administrator')
        log_audit_event(
            module='administration',
            action_type='STAFF_USER_CREATED',
            target_identifier=str(user.id),
            description=f"Admin {admin_name} created staff account for {user.name} (@{user.username}, Role: {user.role}) with temporary password",
            actor_name=admin_name
        )

        return Response({
            'success': True,
            'user': UserSerializer(user).data,
            'temporaryPassword': temp_password,
            'message': 'Staff account created successfully.'
        }, status=status.HTTP_201_CREATED)

@api_view(['GET', 'PATCH', 'PUT', 'DELETE'])
@permission_classes([AllowAny])
def staff_user_detail_view(request, user_id):
    try:
        user = User.objects.get(id=user_id)
    except User.DoesNotExist:
        return Response({'error': 'Staff user not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        return Response(UserSerializer(user).data)

    elif request.method in ['PATCH', 'PUT']:
        data = request.data
        for field in ['first_name', 'last_name', 'middle_name', 'phone', 'alternate_phone', 'email', 'license_number', 'role', 'primary_role']:
            if field in data:
                setattr(user, field, data[field])
        if 'name' in data:
            user.name = data['name']
        elif 'first_name' in data or 'last_name' in data:
            user.name = f"{user.first_name} {user.last_name}".strip()
        user.save()

        log_audit_event(
            module='administration',
            action_type='STAFF_USER_UPDATED',
            target_identifier=str(user.id),
            description=f"Updated profile for staff member {user.name}",
            actor_name=request.data.get('adminName', 'Admin')
        )
        return Response(UserSerializer(user).data)

    elif request.method == 'DELETE':
        if user.role == 'Super Admin':
            active_super_admins = User.objects.filter(role='Super Admin', is_active=True).exclude(id=user.id).count()
            if active_super_admins == 0:
                return Response({'error': 'Cannot delete the only Super Admin.'}, status=status.HTTP_400_BAD_REQUEST)
        user_name = user.name
        user.delete()
        log_audit_event(
            module='administration',
            action_type='STAFF_USER_DELETED',
            target_identifier=str(user_id),
            description=f"Deleted staff member {user_name}",
            actor_name=request.data.get('adminName', 'Admin')
        )
        return Response({'success': True, 'message': 'Staff user deleted.'}, status=status.HTTP_204_NO_CONTENT)

@api_view(['POST'])
@permission_classes([AllowAny])
def staff_user_reset_password_view(request, user_id):
    user = User.objects.filter(id=user_id).first()
    if not user:
        return Response({'error': 'Staff user not found'}, status=status.HTTP_404_NOT_FOUND)

    admin_name = request.data.get('adminName', 'Administrator')
    temp_password = request.data.get('password') or request.data.get('temporary_password')
    if not temp_password:
        random_digits = random.randint(1000, 9999)
        temp_password = f"Reset#{random_digits}"

    user.set_password(temp_password)
    user.must_change_password = True
    user.is_temporary_password = True
    user.password_reset_notice = {
        'reset_at': datetime.now(timezone.utc).isoformat(),
        'reset_by': admin_name,
        'acknowledged': False
    }
    user.save()

    log_audit_event(
        module='security',
        action_type='STAFF_PASSWORD_RESET',
        target_identifier=str(user.id),
        description=f"Administrator {admin_name} reset password for staff member {user.name} (@{user.username})",
        actor_name=admin_name
    )

    return Response({
        'success': True,
        'user': UserSerializer(user).data,
        'temporaryPassword': temp_password,
        'message': f"Password for {user.name} was successfully reset."
    })

@api_view(['PATCH', 'POST'])
@permission_classes([AllowAny])
def staff_user_status_view(request, user_id):
    user = User.objects.filter(id=user_id).first()
    if not user:
        return Response({'error': 'Staff user not found'}, status=status.HTTP_404_NOT_FOUND)

    active = request.data.get('is_active', request.data.get('active', True))
    
    # Safety rule: Do not deactivate final active Super Admin
    if user.role == 'Super Admin' and not active:
        remaining = User.objects.filter(role='Super Admin', is_active=True).exclude(id=user.id).count()
        if remaining == 0:
            return Response({'error': 'Action Denied: You cannot deactivate the final viable Super Admin account.'}, status=status.HTTP_400_BAD_REQUEST)

    user.is_active = active
    user.save()

    admin_name = request.data.get('adminName', 'Administrator')
    log_audit_event(
        module='administration',
        action_type='STAFF_STATUS_CHANGED',
        target_identifier=str(user.id),
        description=f"Administrator {admin_name} {'activated' if active else 'deactivated'} account for {user.name}",
        actor_name=admin_name
    )

    return Response({
        'success': True,
        'user': UserSerializer(user).data,
        'message': f"Account for {user.name} was {'activated' if active else 'deactivated'}."
    })

@api_view(['POST', 'PATCH', 'PUT'])
@permission_classes([AllowAny])
def staff_user_assign_roles_view(request, user_id):
    user = User.objects.filter(id=user_id).first()
    if not user:
        return Response({'error': 'Staff user not found'}, status=status.HTTP_404_NOT_FOUND)

    assigned_roles = request.data.get('assigned_roles', request.data.get('assignedRoles', []))
    primary_role = request.data.get('primary_role', request.data.get('primaryRole', None))
    admin_name = request.data.get('adminName', 'Administrator')

    if not isinstance(assigned_roles, list) or len(assigned_roles) == 0:
        return Response({'error': 'At least one role must be assigned to the staff user.'}, status=status.HTTP_400_BAD_REQUEST)

    # Clean roles list
    clean_roles = [str(r).strip() for r in assigned_roles if str(r).strip()]
    if not clean_roles:
        return Response({'error': 'Valid role list required.'}, status=status.HTTP_400_BAD_REQUEST)

    # Validate primary role
    if not primary_role or primary_role not in clean_roles:
        primary_role = clean_roles[0]

    # Safety check: Cannot remove Super Admin role from last Super Admin
    if user.role == 'Super Admin' and 'Super Admin' not in clean_roles:
        remaining = User.objects.filter(role='Super Admin', is_active=True).exclude(id=user.id).count()
        if remaining == 0:
            return Response({'error': 'Action Denied: You cannot revoke Super Admin from the final viable Super Admin account.'}, status=status.HTTP_400_BAD_REQUEST)

    user.assigned_roles = clean_roles
    user.primary_role = primary_role
    # If current role is not in the assigned roles, set active role to primary role
    if user.role not in clean_roles:
        user.role = primary_role
    user.save()

    log_audit_event(
        module='administration',
        action_type='STAFF_ROLES_ASSIGNED',
        target_identifier=str(user.id),
        description=f"Admin {admin_name} assigned roles [{', '.join(clean_roles)}] (Primary: {primary_role}) to {user.name} (@{user.username})",
        actor_name=admin_name
    )

    return Response({
        'success': True,
        'user': UserSerializer(user).data,
        'message': f"Assigned roles updated for {user.name}."
    })

@api_view(['GET', 'POST'])
@permission_classes([AllowAny])
def custom_roles_view(request):
    if request.method == 'GET':
        roles = CustomRole.objects.all().order_by('name')
        return Response(CustomRoleSerializer(roles, many=True).data)

    elif request.method == 'POST':
        serializer = CustomRoleSerializer(data=request.data)
        if serializer.is_valid():
            role = serializer.save()
            log_audit_event(
                module='administration',
                action_type='CUSTOM_ROLE_CREATED',
                target_identifier=str(role.id),
                description=f"Created custom RBAC role: {role.name}",
                actor_name=request.data.get('actorName', 'Admin')
            )
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

@api_view(['POST'])
@permission_classes([AllowAny])
def purge_production_data_view(request):
    """
    Safely purges operational/transactional records from PostgreSQL.
    Supports granular selective purging based on 'categories' and 'subfeatures' in request.data.
    Always protects Super Admin account ('Admink19' / 'superadmin').
    """
    from django.db import transaction
    from apps.sales.models import Sale, SaleLine, SaleTender, CashShift, DraftSale, SaleReturn, CustomerCreditNote, CreditPayment
    from apps.procurement.models import PurchaseOrder, PurchaseOrderLine, GoodsReceiptNote, GoodsReceiptLine
    from apps.inventory.models import Batch, StockBalance, StockMovement, StockAdjustment
    from apps.catalogue.models import Product, ProductPackagingUnit, StockAlertRule, ImportJob, Category, UnitOfMeasure, DosageForm, DosagePreset
    from apps.parties.models import Supplier, Customer
    from apps.finance.models import Expense, ExpenseCategory, BusinessLoan, DailyCashUp
    from apps.authentication.models import User, CustomRole
    from apps.administration.models import StorageLocation
    from apps.audit.models import AuditEvent

    categories = request.data.get('categories')
    subfeatures = request.data.get('subfeatures', {})

    is_selective = (isinstance(categories, list) and len(categories) > 0) or (isinstance(subfeatures, dict) and len(subfeatures) > 0)

    def should_purge(sub_key, parent_cat):
        if isinstance(subfeatures, dict) and len(subfeatures) > 0:
            if sub_key in subfeatures:
                return bool(subfeatures[sub_key])
        if isinstance(categories, list) and len(categories) > 0:
            return parent_cat in categories
        return not is_selective

    try:
        with transaction.atomic():
            purged = []

            # 1. Sales Transactions & Invoices
            if should_purge('sales_invoices', 'sales'):
                SaleTender.objects.all().delete()
                SaleLine.objects.all().delete()
                SaleReturn.objects.all().delete()
                CustomerCreditNote.objects.all().delete()
                CreditPayment.objects.all().delete()
                Sale.objects.all().delete()
                purged.append('sales_invoices')

            # 1b. Draft & Held Sales Carts
            if should_purge('sales_drafts', 'sales'):
                DraftSale.objects.all().delete()
                purged.append('sales_drafts')

            # 1c. Cashier Shifts (Can only be deleted if Sales are deleted or don't exist)
            if should_purge('sales_shifts', 'sales'):
                if not Sale.objects.exists():
                    CashShift.objects.all().delete()
                    purged.append('sales_shifts')

            # 2. Procurement (GRNs first, then Purchase Orders)
            if should_purge('procurement_grns', 'procurement'):
                GoodsReceiptLine.objects.all().delete()
                GoodsReceiptNote.objects.all().delete()
                purged.append('procurement_grns')

            if should_purge('procurement_orders', 'procurement'):
                PurchaseOrderLine.objects.all().delete()
                PurchaseOrder.objects.all().delete()
                purged.append('procurement_orders')

            # 3. Inventory Movements & Adjustments
            if should_purge('inventory_movements', 'inventory_batches'):
                StockAdjustment.objects.all().delete()
                StockMovement.objects.all().delete()
                purged.append('inventory_movements')

            # 3b. Physical Batches & Stock Balances
            if should_purge('inventory_batches', 'inventory_batches'):
                # Ensure movements are deleted first to satisfy batch references
                StockMovement.objects.all().delete()
                StockBalance.objects.all().delete()
                Batch.objects.all().delete()
                purged.append('inventory_batches')

            # 3c. Storage Locations / Bins
            if should_purge('inventory_storage', 'inventory_batches'):
                StorageLocation.objects.all().delete()
                purged.append('inventory_storage')

            # 4. Finance & Accounts
            if should_purge('finance_expenses', 'finance_expenses'):
                Expense.objects.all().delete()
                purged.append('finance_expenses')

            if should_purge('finance_expense_categories', 'finance_expenses'):
                if not Expense.objects.exists():
                    ExpenseCategory.objects.all().delete()
                    purged.append('finance_expense_categories')

            if should_purge('finance_loans', 'finance_expenses'):
                BusinessLoan.objects.all().delete()
                purged.append('finance_loans')

            if should_purge('finance_cashup', 'finance_expenses'):
                DailyCashUp.objects.all().delete()
                purged.append('finance_cashup')

            # 5. Product Formulary & Catalogue
            if should_purge('catalogue_alert_rules', 'catalogue_products'):
                StockAlertRule.objects.all().delete()
                purged.append('catalogue_alert_rules')

            if should_purge('catalogue_products', 'catalogue_products'):
                StockAlertRule.objects.all().delete()
                ImportJob.objects.all().delete()
                ProductPackagingUnit.objects.all().delete()
                Product.objects.all().delete()
                purged.append('catalogue_products')
            elif not is_selective:
                ImportJob.objects.all().delete()

            # 5b. Therapeutic Categories (can be wiped or kept)
            if should_purge('catalogue_categories', 'catalogue_categories'):
                if not Product.objects.exists():
                    Category.objects.all().delete()
                    purged.append('catalogue_categories')

            # 5c. Units of Measure, Dosage Forms & Presets (can be wiped or kept)
            if should_purge('catalogue_units', 'catalogue_products'):
                if not Product.objects.exists():
                    DosagePreset.objects.all().delete()
                    DosageForm.objects.all().delete()
                    UnitOfMeasure.objects.all().delete()
                    purged.append('catalogue_units')

            if should_purge('catalogue_presets', 'catalogue_products'):
                DosagePreset.objects.all().delete()
                purged.append('catalogue_presets')

            # 6. Commercial Parties (Customers & Suppliers)
            if should_purge('parties_customers', 'parties_customers'):
                Customer.objects.all().delete()
                purged.append('parties_customers')

            if should_purge('parties_suppliers', 'parties_suppliers'):
                Supplier.objects.all().delete()
                purged.append('parties_suppliers')

            # 7. Staff Users (strictly protecting Admink19 / superadmin)
            if should_purge('users_staff', 'users_staff'):
                User.objects.exclude(
                    username__in=['Admink19', 'admink19', 'superadmin', 'Superadmin']
                ).exclude(is_superuser=True).delete()
                purged.append('users_staff')

            # 8. Custom Roles
            if should_purge('roles_custom', 'roles_permissions'):
                CustomRole.objects.all().delete()
                purged.append('roles_custom')

            # 9. Audit Logs
            if should_purge('system_logs', 'system_logs'):
                AuditEvent.objects.all().delete()
                purged.append('system_logs')

            actor = request.data.get('actorName', 'Super Admin')
            log_audit_event(
                module='administration',
                action_type='PRODUCTION_DATA_PURGED',
                target_identifier='DATABASE_PURGE',
                description=f'Selective system reset executed for: {", ".join(purged)}',
                actor_name=actor
            )

        return Response({
            'success': True,
            'purgedCategories': purged,
            'message': f'System data successfully purged for {len(purged)} selected components.'
        })
    except Exception as e:
        return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

