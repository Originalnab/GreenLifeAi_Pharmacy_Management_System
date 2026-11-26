import React, { useState, useEffect } from 'react';
import { Truck, X, CheckCircle2, RefreshCw, AlertCircle, Building2 } from 'lucide-react';
import { usePharmacy } from '../../../context/PharmacyContext';
import { Supplier } from '../../../types';

interface QuickAddSupplierModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSupplierCreated: (newSupplier: Supplier) => void;
  initialName?: string;
}

export const QuickAddSupplierModal: React.FC<QuickAddSupplierModalProps> = ({
  isOpen,
  onClose,
  onSupplierCreated,
  initialName = ''
}) => {
  const { addSupplier, toast } = usePharmacy();

  const generateSupplierCode = (name?: string) => {
    let prefix = 'SUP';
    if (name) {
      const clean = name.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4);
      if (clean.length >= 3) prefix = clean;
    }
    const rand = Math.floor(100 + Math.random() * 900);
    return `${prefix}-${rand}`;
  };

  const [formData, setFormData] = useState({
    code: generateSupplierCode(initialName),
    name: initialName,
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    paymentTermsDays: 30,
    outstandingBalance: 0
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Re-generate or initialize form when opened
  useEffect(() => {
    if (isOpen) {
      setFormData({
        code: generateSupplierCode(initialName),
        name: initialName,
        contactPerson: '',
        phone: '',
        email: '',
        address: '',
        paymentTermsDays: 30,
        outstandingBalance: 0
      });
      setErrorMsg('');
      setIsSubmitting(false);
    }
  }, [isOpen, initialName]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = formData.name.trim();
    const trimmedPhone = formData.phone.trim();

    if (!trimmedName) {
      setErrorMsg('Please enter the supplier company / distributor name.');
      toast.warning('Supplier company name is required.', 'Required Field');
      return;
    }

    if (!trimmedPhone) {
      setErrorMsg('Please enter a valid contact phone number.');
      toast.warning('Contact phone number is required.', 'Required Field');
      return;
    }

    setIsSubmitting(true);
    try {
      const newSupplier = addSupplier({
        id: `sup_${Date.now()}`,
        code: formData.code.trim().toUpperCase(),
        name: trimmedName,
        contactPerson: formData.contactPerson.trim() || 'Sales Representative',
        phone: trimmedPhone,
        email: formData.email.trim(),
        address: formData.address.trim(),
        paymentTermsDays: Number(formData.paymentTermsDays) || 30,
        outstandingBalance: Number(formData.outstandingBalance) || 0,
        status: 'ACTIVE'
      });

      toast.success(`Supplier "${newSupplier.name}" registered with Code ${newSupplier.code}!`, 'Supplier Created');
      onSupplierCreated(newSupplier);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create supplier.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150">
      <div 
        className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-start pb-3 border-b border-slate-100 dark:border-slate-800 flex-shrink-0">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center space-x-2">
              <span className="p-1.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 rounded-lg">
                <Truck className="w-5 h-5" />
              </span>
              <span>Register New Wholesale Supplier</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Instantly link vendor credentials to current inward invoice without interrupting stock intake
            </p>
          </div>
          <button 
            type="button" 
            onClick={onClose} 
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error message banner if any */}
        {errorMsg && (
          <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center space-x-2 flex-shrink-0">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="space-y-3.5 overflow-y-auto pr-1 flex-1 text-xs">
          {/* Supplier Code & Company Name */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">
                Supplier Code <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center space-x-1">
                <input
                  type="text"
                  required
                  value={formData.code}
                  onChange={e => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  className="w-full px-2.5 py-2 border rounded-lg bg-slate-50 dark:bg-slate-800 font-mono font-bold text-xs border-slate-300 dark:border-slate-700 focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, code: generateSupplierCode(formData.name) })}
                  title="Re-roll Code"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              <span className="text-[10px] text-emerald-600 font-medium mt-0.5 block">✓ Auto-Assigned Code</span>
            </div>

            <div className="sm:col-span-2">
              <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">
                Distributor / Company Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="e.g. Ernest Chemist Wholesale Ltd"
                  value={formData.name}
                  onChange={e => {
                    const name = e.target.value;
                    setFormData({ ...formData, name });
                  }}
                  className="w-full pl-8 pr-3 py-2 border rounded-lg bg-white dark:bg-slate-800 font-bold focus:ring-2 focus:ring-emerald-500 border-slate-300 dark:border-slate-700 text-xs"
                />
                <Building2 className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
            </div>
          </div>

          {/* Contact Person & Telephone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">
                Primary Contact Person
              </label>
              <input
                type="text"
                placeholder="e.g. Mr. Frank Appiah (Sales Rep)"
                value={formData.contactPerson}
                onChange={e => setFormData({ ...formData, contactPerson: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-slate-800 font-medium focus:ring-2 focus:ring-emerald-500 border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>

            <div>
              <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">
                Contact Phone <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                placeholder="+233 24 000 0000"
                value={formData.phone}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-slate-800 font-medium focus:ring-2 focus:ring-emerald-500 border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
          </div>

          {/* Email & Warehouse Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">
                Orders Email
              </label>
              <input
                type="email"
                placeholder="orders@distributor.com"
                value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-slate-800 focus:ring-2 focus:ring-emerald-500 border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>

            <div>
              <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">
                Warehouse Depot / Address
              </label>
              <input
                type="text"
                placeholder="Plot 12 Heavy Industrial Area, Tema"
                value={formData.address}
                onChange={e => setFormData({ ...formData, address: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-slate-800 focus:ring-2 focus:ring-emerald-500 border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
          </div>

          {/* Payment Terms & Initial AP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
            <div>
              <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">
                Payment Terms (Days Net) <span className="text-rose-500">*</span>
              </label>
              <select
                value={formData.paymentTermsDays}
                onChange={e => setFormData({ ...formData, paymentTermsDays: parseInt(e.target.value) || 30 })}
                className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-slate-800 font-bold border-slate-300 dark:border-slate-700 text-xs focus:ring-2 focus:ring-emerald-500"
              >
                <option value={7}>7 Days (Weekly Settlement)</option>
                <option value={14}>14 Days (Bi-weekly Settlement)</option>
                <option value={30}>30 Days (Standard Net Terms)</option>
                <option value={45}>45 Days (Extended Net Terms)</option>
                <option value={60}>60 Days (Wholesale Consignment)</option>
              </select>
              <span className="text-[10px] text-slate-400 mt-0.5 block">Invoice maturity window</span>
            </div>

            <div>
              <label className="font-semibold block mb-1 text-slate-800 dark:text-slate-200">
                Initial AP Balance (Optional)
              </label>
              <input
                type="number"
                min="0"
                step="10"
                value={formData.outstandingBalance}
                onChange={e => setFormData({ ...formData, outstandingBalance: parseFloat(e.target.value) || 0 })}
                className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-slate-800 font-bold font-mono border-slate-300 dark:border-slate-700 text-xs focus:ring-2 focus:ring-emerald-500"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Existing payable debt owed</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100 dark:border-slate-800 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 border rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-300 dark:border-slate-700 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-md transition flex items-center space-x-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Registering...' : 'Save & Select Supplier'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
