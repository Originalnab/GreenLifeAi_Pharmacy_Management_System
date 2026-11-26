import React, { useState, useMemo } from 'react';
import { 
  ShieldAlert, CheckCircle2, AlertTriangle, Download, 
  Trash2, X, RefreshCw, ShoppingCart, Package, Boxes, 
  Truck, Users, DollarSign, KeyRound, Building2, Printer, 
  Terminal, ShieldCheck, CheckSquare, Square, MinusSquare, 
  Layers, Sparkles, Loader2, ChevronDown, ChevronRight
} from 'lucide-react';
import { usePharmacy } from '../../context/PharmacyContext';
import { PurgeDataCategory, SelectivePurgeOptions } from '../../types';

interface SelectiveSystemResetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (backupFilename?: string) => void;
}

export interface SubFeatureMeta {
  id: string;
  label: string;
  description: string;
  count?: number;
  unit?: string;
  defaultTransactional: boolean;
}

export interface DomainCategoryMeta {
  id: PurgeDataCategory;
  title: string;
  menuSection: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  count: number;
  unit: string;
  isDestructiveRisk: 'HIGH' | 'MEDIUM' | 'STANDARD';
  defaultTransactional: boolean;
  subFeatures: SubFeatureMeta[];
}

export const SelectiveSystemResetModal: React.FC<SelectiveSystemResetModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { 
    products, 
    batches, 
    sales, 
    shifts, 
    suppliers, 
    customers, 
    purchaseOrders, 
    expenses, 
    loans, 
    users, 
    customRoles, 
    categories,
    systemLogs,
    purgeProductionData,
    toast 
  } = usePharmacy();

  // Granular sub-feature selection state
  const [subFeatures, setSubFeatures] = useState<Record<string, boolean>>({
    // 1. Catalogue & Formulary
    catalogue_products: false,
    catalogue_units: false,
    catalogue_categories: false,
    catalogue_presets: false,
    catalogue_alert_rules: false,

    // 2. Sales & POS
    sales_invoices: true,
    sales_shifts: false,
    sales_drafts: true,

    // 3. Inventory & Stocks
    inventory_batches: true,
    inventory_movements: true,
    inventory_storage: false,

    // 4. Procurement
    procurement_orders: true,
    procurement_grns: true,

    // 5. Finance & Accounts
    finance_expenses: true,
    finance_expense_categories: false,
    finance_loans: false,
    finance_cashup: true,

    // 6. Parties & Commercial
    parties_suppliers: false,
    parties_customers: false,

    // 7. Administration & Users
    users_staff: false,
    roles_custom: false,
    system_profile: false,
    printer_config: false,

    // 8. Diagnostic Logs
    system_logs: false,
  });

  // Track expanded cards for sub-feature drilldown
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({
    catalogue_products: true,
    sales: true,
    inventory_batches: false,
    finance_expenses: false,
  });

  const [confirmInput, setConfirmInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Metadata for all system domains and their sub-features
  const domainCategories: DomainCategoryMeta[] = useMemo(() => [
    {
      id: 'catalogue_products',
      title: 'Product Formulary & Catalogue',
      menuSection: 'Formulary & Drugs',
      icon: Package,
      description: 'Master medications, units of measure, drug categories, and dosage presets.',
      count: products.length,
      unit: 'products',
      isDestructiveRisk: 'HIGH',
      defaultTransactional: false,
      subFeatures: [
        {
          id: 'catalogue_products',
          label: 'Master Medications & Formulations',
          description: 'Brand names, generic formulations, strengths, and barcodes.',
          count: products.length,
          unit: 'products',
          defaultTransactional: false,
        },
        {
          id: 'catalogue_units',
          label: 'Units of Measure & Packaging Tiers',
          description: 'Pack, Strip, Piece, Box, Bottle multipliers and pricing tiers.',
          count: 8,
          unit: 'units',
          defaultTransactional: false,
        },
        {
          id: 'catalogue_categories',
          label: 'Therapeutic Categories',
          description: 'Drug classifications (Antibiotics, Analgesics, Antimalarials, etc.).',
          count: categories.length,
          unit: 'categories',
          defaultTransactional: false,
        },
        {
          id: 'catalogue_presets',
          label: 'Dosage Forms & Clinical Instructions',
          description: 'Tablet, Syrup forms, and preset frequency directions (TDS x 5d).',
          count: 12,
          unit: 'presets',
          defaultTransactional: false,
        },
        {
          id: 'catalogue_alert_rules',
          label: 'Stock Reorder Threshold Rules',
          description: 'Minimum stock alert levels and low-stock reorder triggers.',
          count: products.length,
          unit: 'rules',
          defaultTransactional: false,
        },
      ],
    },
    {
      id: 'sales',
      title: 'Sales & POS Invoicing',
      menuSection: 'Point of Sale & Invoices',
      icon: ShoppingCart,
      description: 'Customer checkout invoices, receipt history, held orders, and cash drawer shifts.',
      count: sales.length,
      unit: 'invoices',
      isDestructiveRisk: 'HIGH',
      defaultTransactional: true,
      subFeatures: [
        {
          id: 'sales_invoices',
          label: 'Sales Invoices & Payment Tenders',
          description: 'Completed customer sales receipts, sold items, and payment breakdowns.',
          count: sales.length,
          unit: 'invoices',
          defaultTransactional: true,
        },
        {
          id: 'sales_shifts',
          label: 'Cashier Shifts & Drawer Registers',
          description: 'Cashier shift logs, drawer opening floats, and closing balancing sheets.',
          count: shifts.length,
          unit: 'shifts',
          defaultTransactional: false,
        },
        {
          id: 'sales_drafts',
          label: 'Held Orders & Shopping Cart Drafts',
          description: 'Unfinished orders saved on hold by cashiers during checkout.',
          count: 0,
          unit: 'held carts',
          defaultTransactional: true,
        },
      ],
    },
    {
      id: 'inventory_batches',
      title: 'Inventory & Stock Batches',
      menuSection: 'Stocks & Storage Bins',
      icon: Boxes,
      description: 'Physical batches, stock-on-hand quantities, expiry schedules, and audit movements.',
      count: batches.length,
      unit: 'batches',
      isDestructiveRisk: 'HIGH',
      defaultTransactional: true,
      subFeatures: [
        {
          id: 'inventory_batches',
          label: 'Physical Batches & Quantities on Hand',
          description: 'Batch numbers, manufacturer expiry dates, and current stock counts.',
          count: batches.length,
          unit: 'batches',
          defaultTransactional: true,
        },
        {
          id: 'inventory_movements',
          label: 'Stock Movement Audit Trail',
          description: 'Intake/dispense audit log and physical inventory adjustments.',
          count: batches.length * 2,
          unit: 'movements',
          defaultTransactional: true,
        },
        {
          id: 'inventory_storage',
          label: 'Storage Locations & Shelf Bins',
          description: 'Dispensary shelf locations, cold storage room, and bin aisles.',
          count: 4,
          unit: 'locations',
          defaultTransactional: false,
        },
      ],
    },
    {
      id: 'procurement',
      title: 'Procurement & Purchases',
      menuSection: 'Procurement & GRN',
      icon: Truck,
      description: 'Purchase orders (PO) and Goods Received Notes (GRN) from distributors.',
      count: purchaseOrders.length,
      unit: 'orders',
      isDestructiveRisk: 'HIGH',
      defaultTransactional: true,
      subFeatures: [
        {
          id: 'procurement_orders',
          label: 'Purchase Orders (PO)',
          description: 'Supplier orders, ordered line quantities, and procurement states.',
          count: purchaseOrders.length,
          unit: 'orders',
          defaultTransactional: true,
        },
        {
          id: 'procurement_grns',
          label: 'Goods Received Notes (GRN)',
          description: 'Intake delivery inspection notes and supplier invoices received.',
          count: purchaseOrders.length,
          unit: 'GRNs',
          defaultTransactional: true,
        },
      ],
    },
    {
      id: 'finance_expenses',
      title: 'Finance & Accounts',
      menuSection: 'Finance & Accounts',
      icon: DollarSign,
      description: 'Disbursement vouchers, expense categories, business loans, and day-end cashups.',
      count: expenses.length + loans.length,
      unit: 'records',
      isDestructiveRisk: 'MEDIUM',
      defaultTransactional: true,
      subFeatures: [
        {
          id: 'finance_expenses',
          label: 'Operational Expense Entries',
          description: 'Petty cash records and operational disbursement vouchers.',
          count: expenses.length,
          unit: 'expenses',
          defaultTransactional: true,
        },
        {
          id: 'finance_expense_categories',
          label: 'Expense Categories',
          description: 'Pre-configured categories (Rent, Utilities, Salaries, Transport, etc.).',
          count: 6,
          unit: 'categories',
          defaultTransactional: false,
        },
        {
          id: 'finance_loans',
          label: 'Business Loans & Amortization',
          description: 'Commercial loan schedules, repayments, and outstanding balances.',
          count: loans.length,
          unit: 'loans',
          defaultTransactional: false,
        },
        {
          id: 'finance_cashup',
          label: 'Daily Register Cash-Up Sheets',
          description: 'End-of-day register drawer reconciliation sheets and variance logs.',
          count: shifts.length,
          unit: 'cash-ups',
          defaultTransactional: true,
        },
      ],
    },
    {
      id: 'parties_suppliers',
      title: 'Suppliers & Wholesalers',
      menuSection: 'Parties & Commercial',
      icon: Building2,
      description: 'Wholesale pharmaceutical distributors, vendor credit terms, and contacts.',
      count: suppliers.length,
      unit: 'suppliers',
      isDestructiveRisk: 'MEDIUM',
      defaultTransactional: false,
      subFeatures: [
        {
          id: 'parties_suppliers',
          label: 'Wholesale Supplier Directory',
          description: 'Pharmaceutical distributor accounts, representative contacts, and credit terms.',
          count: suppliers.length,
          unit: 'suppliers',
          defaultTransactional: false,
        },
      ],
    },
    {
      id: 'parties_customers',
      title: 'Customers & Patients',
      menuSection: 'Parties & Commercial',
      icon: Users,
      description: 'Patient medical profiles, contact directories, and chronic care tags.',
      count: customers.length,
      unit: 'customers',
      isDestructiveRisk: 'MEDIUM',
      defaultTransactional: false,
      subFeatures: [
        {
          id: 'parties_customers',
          label: 'Customer Accounts & Patient Profiles',
          description: 'Patient contact profiles, credit limits, and chronic disease tags.',
          count: customers.length,
          unit: 'patients',
          defaultTransactional: false,
        },
      ],
    },
    {
      id: 'users_staff',
      title: 'Staff Directory & Access Accounts',
      menuSection: 'Administration & Governance',
      icon: Users,
      description: 'Non-admin employee accounts. (Super Admin "Admink19" is strictly preserved).',
      count: Math.max(0, users.length - 1),
      unit: 'staff',
      isDestructiveRisk: 'HIGH',
      defaultTransactional: false,
      subFeatures: [
        {
          id: 'users_staff',
          label: 'Non-Admin Staff Accounts',
          description: 'Pharmacist, Cashier, and Manager logins. Super Admin is 100% protected.',
          count: Math.max(0, users.length - 1),
          unit: 'accounts',
          defaultTransactional: false,
        },
      ],
    },
    {
      id: 'roles_permissions',
      title: 'Custom Roles & RBAC Matrix',
      menuSection: 'Administration & Governance',
      icon: KeyRound,
      description: 'Custom-defined roles and permission matrix overrides.',
      count: customRoles.length,
      unit: 'roles',
      isDestructiveRisk: 'STANDARD',
      defaultTransactional: false,
      subFeatures: [
        {
          id: 'roles_custom',
          label: 'Custom Role Definitions',
          description: 'User-created roles and specific granular authority overrides.',
          count: customRoles.length,
          unit: 'roles',
          defaultTransactional: false,
        },
      ],
    },
    {
      id: 'system_profile',
      title: 'Pharmacy Premises & Legal Profile',
      menuSection: 'Administration & Governance',
      icon: Building2,
      description: 'Resets pharmacy legal name, trade name, premises license, and superintendent accreditation.',
      count: 1,
      unit: 'profile',
      isDestructiveRisk: 'STANDARD',
      defaultTransactional: false,
      subFeatures: [
        {
          id: 'system_profile',
          label: 'Pharmacy Premises License & Legal Accreditation',
          description: 'Resets official dispensary registration, TIN, and Superintendent Pharmacist details.',
          count: 1,
          unit: 'profile',
          defaultTransactional: false,
        },
      ],
    },
    {
      id: 'printer_config',
      title: 'Thermal Printer & Receipt Layouts',
      menuSection: 'Hardware & Layout',
      icon: Printer,
      description: 'Resets receipt display toggles, thermal width, custom header notes, and disclaimer policies.',
      count: 1,
      unit: 'config',
      isDestructiveRisk: 'STANDARD',
      defaultTransactional: false,
      subFeatures: [
        {
          id: 'printer_config',
          label: 'POS Receipt Canvas & Print Toggles',
          description: 'Resets header logo, tender breakdown toggles, expiry date display, and footer notes.',
          count: 1,
          unit: 'config',
          defaultTransactional: false,
        },
      ],
    },
    {
      id: 'system_logs',
      title: 'Audit Trail & Diagnostic Logs',
      menuSection: 'Audit & Compliance',
      icon: Terminal,
      description: 'Internal system logs, operator action history, and historical backup snapshot entries.',
      count: systemLogs.length,
      unit: 'logs',
      isDestructiveRisk: 'STANDARD',
      defaultTransactional: false,
      subFeatures: [
        {
          id: 'system_logs',
          label: 'System Audit Logs & Event History',
          description: 'Security audit trail, login timestamps, and historical snapshot records.',
          count: systemLogs.length,
          unit: 'logs',
          defaultTransactional: false,
        },
      ],
    },
  ], [products, batches, sales, shifts, suppliers, customers, purchaseOrders, expenses, loans, users, customRoles, categories, systemLogs]);

  // All sub-feature IDs across all domains
  const allSubFeatureIds = useMemo(() => {
    const ids: string[] = [];
    domainCategories.forEach(cat => {
      cat.subFeatures.forEach(sub => ids.push(sub.id));
    });
    return ids;
  }, [domainCategories]);

  // Master "Clear All" status check
  const isAllSelected = useMemo(() => {
    return allSubFeatureIds.length > 0 && allSubFeatureIds.every(id => !!subFeatures[id]);
  }, [allSubFeatureIds, subFeatures]);

  const activeSelectedCount = useMemo(() => {
    return allSubFeatureIds.filter(id => !!subFeatures[id]).length;
  }, [allSubFeatureIds, subFeatures]);

  // Master single-check toggle: Clear All vs Deselect All
  const toggleMasterAll = () => {
    const nextState = !isAllSelected;
    const updated: Record<string, boolean> = {};
    allSubFeatureIds.forEach(id => {
      updated[id] = nextState;
    });
    setSubFeatures(updated);
  };

  // Toggle all sub-features of a parent domain
  const toggleCategoryMaster = (cat: DomainCategoryMeta) => {
    const allCatSubIds = cat.subFeatures.map(s => s.id);
    const areAllCatSelected = allCatSubIds.every(id => !!subFeatures[id]);
    const nextVal = !areAllCatSelected;

    setSubFeatures(prev => {
      const next = { ...prev };
      allCatSubIds.forEach(id => {
        next[id] = nextVal;
      });
      return next;
    });
  };

  // Toggle individual sub-feature
  const toggleSubFeature = (subId: string) => {
    setSubFeatures(prev => ({
      ...prev,
      [subId]: !prev[subId]
    }));
  };

  // Toggle card expansion
  const toggleCardExpansion = (catId: string) => {
    setExpandedCards(prev => ({
      ...prev,
      [catId]: !prev[catId]
    }));
  };

  // Preset Handlers
  const applyPreset = (preset: 'all' | 'transactional' | 'inventory_only' | 'none') => {
    const updated: Record<string, boolean> = {};

    if (preset === 'all') {
      allSubFeatureIds.forEach(id => updated[id] = true);
    } else if (preset === 'none') {
      allSubFeatureIds.forEach(id => updated[id] = false);
    } else if (preset === 'transactional') {
      domainCategories.forEach(cat => {
        cat.subFeatures.forEach(sub => {
          updated[sub.id] = sub.defaultTransactional;
        });
      });
    } else if (preset === 'inventory_only') {
      allSubFeatureIds.forEach(id => {
        updated[id] = (id === 'inventory_batches' || id === 'inventory_movements');
      });
    }

    setSubFeatures(updated);
  };

  const handleExecuteReset = async () => {
    if (confirmInput.trim().toUpperCase() !== 'CONFIRM RESET') {
      toast.warning('Please type "CONFIRM RESET" to authorize selective data reset.', 'Confirmation Required');
      return;
    }

    if (activeSelectedCount === 0) {
      toast.warning('Please select at least one sub-feature or category to reset.', 'No Items Selected');
      return;
    }

    setIsProcessing(true);
    try {
      const options: SelectivePurgeOptions = {
        subfeatures: subFeatures,
        actorName: 'Super Admin',
      };

      const res = await purgeProductionData(options);
      setIsProcessing(false);

      if (res.success) {
        onClose();
        if (onSuccess) onSuccess(res.backupFilename);
      }
    } catch (err: any) {
      setIsProcessing(false);
      toast.error(`System reset interrupted: ${err.message}`, 'Reset Failed');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-rose-200 dark:border-rose-900 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0 bg-slate-50/50 dark:bg-slate-800/40 rounded-t-3xl">
          <div className="flex items-center space-x-3.5">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/80 text-rose-600 flex items-center justify-center shrink-0 border border-rose-200 dark:border-rose-900">
              <ShieldAlert className="w-6 h-6 text-rose-600" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white">
                  Selective System Data Reset Center
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 uppercase tracking-wide">
                  Super Admin
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Choose exactly which operational domains and sub-features to wipe and which to preserve for fresh operation.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: Scrollable Categories */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          
          {/* MASTER TOGGLE: Single Checkbox to Wipe All */}
          <div 
            onClick={toggleMasterAll}
            className={`p-4 rounded-2xl border-2 transition flex items-center justify-between cursor-pointer select-none ${
              isAllSelected 
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 shadow-sm' 
                : 'bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <div className="flex items-center space-x-3.5">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold transition ${
                isAllSelected 
                  ? 'bg-rose-600 text-white shadow-sm' 
                  : 'bg-slate-100 dark:bg-slate-700 text-slate-400'
              }`}>
                {isAllSelected ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5" />}
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Select All / Wipe Everything (Full Clean Reset)
                  </h4>
                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-rose-200 dark:bg-rose-900 text-rose-900 dark:text-rose-100">
                    One-Click Clear All
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Check this single box to target all modules and sub-features for complete system wipe.
                </p>
              </div>
            </div>

            <div className="text-xs font-mono font-bold text-rose-600 dark:text-rose-400 shrink-0">
              {isAllSelected ? 'ALL SELECTED' : 'Click to Select All'}
            </div>
          </div>

          {/* Quick Presets Bar */}
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Sparkles className="w-4 h-4 text-brand-600" />
              <span>Quick Presets:</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => applyPreset('transactional')}
                className="px-3 py-1.5 rounded-xl font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 hover:bg-amber-200 transition"
              >
                Transactional Only (Keep Products, Units & Users)
              </button>
              <button
                type="button"
                onClick={() => applyPreset('inventory_only')}
                className="px-3 py-1.5 rounded-xl font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              >
                Inventory Zeroing (Batches Only)
              </button>
              <button
                type="button"
                onClick={() => applyPreset('none')}
                className="px-2.5 py-1.5 rounded-xl font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition"
              >
                Deselect All
              </button>
            </div>
          </div>

          {/* Selected Summary Counter */}
          <div className="flex items-center justify-between text-xs px-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">
              Granular Target Components ({activeSelectedCount} of {allSubFeatureIds.length} items targeted):
            </span>
            <span className="font-mono text-rose-600 font-bold">
              {activeSelectedCount === 0 ? 'Nothing will be deleted' : `${activeSelectedCount} sub-features marked for wipe`}
            </span>
          </div>

          {/* Granular Domain Checklist Cards */}
          <div className="space-y-3">
            {domainCategories.map(cat => {
              const subIds = cat.subFeatures.map(s => s.id);
              const selectedCount = subIds.filter(id => !!subFeatures[id]).length;
              const isAllCatSelected = selectedCount === subIds.length;
              const isSomeCatSelected = selectedCount > 0 && selectedCount < subIds.length;
              const isExpanded = !!expandedCards[cat.id];
              const Icon = cat.icon;

              return (
                <div 
                  key={cat.id}
                  className={`rounded-2xl border transition overflow-hidden ${
                    selectedCount > 0 
                      ? 'border-rose-300 dark:border-rose-900/80 bg-rose-50/20 dark:bg-rose-950/10' 
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40'
                  }`}
                >
                  {/* Category Card Header */}
                  <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                    
                    {/* Master Checkbox for this category */}
                    <div 
                      onClick={() => toggleCategoryMaster(cat)}
                      className="flex items-center space-x-3 cursor-pointer select-none flex-1"
                    >
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold transition shrink-0 ${
                        isAllCatSelected 
                          ? 'bg-rose-600 text-white' 
                          : isSomeCatSelected 
                          ? 'bg-rose-100 dark:bg-rose-950 text-rose-600 border border-rose-300 dark:border-rose-800' 
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                      }`}>
                        {isAllCatSelected ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : isSomeCatSelected ? (
                          <MinusSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2">
                          <Icon className={`w-4 h-4 shrink-0 ${selectedCount > 0 ? 'text-rose-600' : 'text-slate-500'}`} />
                          <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                            {cat.title}
                          </h4>
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                            {cat.menuSection}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                          {cat.description}
                        </p>
                      </div>
                    </div>

                    {/* Sub-feature toggle pill & Expand Button */}
                    <div className="flex items-center space-x-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isAllCatSelected 
                          ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300' 
                          : isSomeCatSelected 
                          ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300' 
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}>
                        {selectedCount} of {cat.subFeatures.length} selected
                      </span>

                      <button
                        type="button"
                        onClick={() => toggleCardExpansion(cat.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        title={isExpanded ? 'Collapse sub-features' : 'Expand sub-features'}
                      >
                        {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Expandable Granular Sub-Features */}
                  {isExpanded && (
                    <div className="px-4 pb-4 pt-1 space-y-2 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/40">
                      <div className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400 pt-1">
                        Select specific sub-components to clear or keep:
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {cat.subFeatures.map(sub => {
                          const isSubSelected = !!subFeatures[sub.id];

                          return (
                            <div 
                              key={sub.id}
                              onClick={() => toggleSubFeature(sub.id)}
                              className={`p-2.5 rounded-xl border text-xs cursor-pointer select-none transition flex items-start space-x-2.5 ${
                                isSubSelected 
                                  ? 'bg-rose-100/50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-900 text-slate-900 dark:text-white' 
                                  : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                              }`}
                            >
                              <div className={`w-4 h-4 mt-0.5 rounded flex items-center justify-center shrink-0 ${
                                isSubSelected ? 'text-rose-600' : 'text-slate-300 dark:text-slate-600'
                              }`}>
                                {isSubSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-bold truncate text-[11px]">
                                    {sub.label}
                                  </span>
                                  {sub.count !== undefined && (
                                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                      {sub.count} {sub.unit || 'items'}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                                  {sub.description}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Safety Guarantee Callout */}
          <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300 space-y-1">
            <div className="font-bold flex items-center space-x-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Mandatory Pre-Reset Safety Snapshot Guarantee:</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              Before wiping any selected records, the system will automatically generate and download a complete database backup snapshot. <strong>Any unselected sub-features (e.g. Units of Measure, Categories, Suppliers) remain 100% intact.</strong>
            </p>
          </div>

          {/* Authorization Confirmation Input */}
          <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 rounded-2xl border border-rose-200 dark:border-rose-900/60 space-y-2">
            <label className="block text-xs font-bold text-rose-900 dark:text-rose-200">
              Type <span className="font-mono underline font-extrabold">CONFIRM RESET</span> to authorize data wipe:
            </label>
            <input
              type="text"
              value={confirmInput}
              onChange={e => setConfirmInput(e.target.value)}
              placeholder="CONFIRM RESET"
              disabled={isProcessing}
              className="w-full p-2.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-800 text-xs font-mono font-bold text-rose-600 placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500 uppercase"
            />
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="p-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-50/50 dark:bg-slate-800/40 rounded-b-3xl">
          <div className="text-xs text-slate-500">
            {activeSelectedCount > 0 ? (
              <span className="text-rose-600 font-bold">
                ⚠️ {activeSelectedCount} sub-features will be reset to 0
              </span>
            ) : (
              <span>No sub-features selected</span>
            )}
          </div>

          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              disabled={isProcessing}
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={confirmInput.trim().toUpperCase() !== 'CONFIRM RESET' || activeSelectedCount === 0 || isProcessing}
              onClick={handleExecuteReset}
              className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold shadow-lg flex items-center space-x-2 transition"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Downloading Safety Backup & Resetting Data...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  <span>Execute Selective Reset ({activeSelectedCount})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
