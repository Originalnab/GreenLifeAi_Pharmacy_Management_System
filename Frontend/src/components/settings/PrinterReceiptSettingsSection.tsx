import React, { useState } from 'react';
import { 
  Printer, FileText, QrCode, Barcode, CheckCircle2, ShieldCheck, 
  Store, Phone, MapPin, Receipt, Sparkles, Sliders, Edit3, Check
} from 'lucide-react';
import { usePharmacy } from '../../context/PharmacyContext';
import { ReceiptPaperSize, PrinterConfig, Sale } from '../../types';
import { ThermalReceipt } from '../receipt/ThermalReceipt';
import { PrintPortal } from '../receipt/PrintPortal';
import { printReceiptElement } from '../../utils/printReceipt';

export const PrinterReceiptSettingsSection: React.FC = () => {
  const { 
    printerConfig, 
    updatePrinterConfig, 
    updateSystemProfile,
    systemProfile, 
    currentUser, 
    operatingMode, 
    formatCurrency,
    toast 
  } = usePharmacy();

  const [printerForm, setPrinterForm] = useState<PrinterConfig>(printerConfig);
  const [isEditingCanvasAddress, setIsEditingCanvasAddress] = useState(false);
  const [canvasAddressDraft, setCanvasAddressDraft] = useState('');

  const handleSavePrinter = (updates: Partial<PrinterConfig>) => {
    const updated = { ...printerForm, ...updates };
    setPrinterForm(updated);
    updatePrinterConfig(updated);
  };

  const triggerSamplePrint = () => {
    toast.info(`Spooling clinical test receipt to "${printerForm.printerName}" (${printerForm.paperSize})...`, 'Printer Spooler');
    setTimeout(() => {
      printReceiptElement('printable-receipt-canvas', printerForm.paperSize);
    }, 150);
  };

  const sampleTestSale: Sale = {
    id: 'sample_test_sale',
    receiptNumber: 'REC-20260920-001',
    createdAt: '2026-09-20 21:45',
    cashierId: currentUser.id,
    cashierName: currentUser.name,
    customerName: 'Walk-In Patient',
    items: [
      {
        productId: 'sample_1',
        productName: 'Amoxicillin 500mg',
        dosageForm: 'Capsule',
        strength: '500mg',
        batchId: 'b1',
        batchNumber: 'AMX-2026-01',
        expiryDate: '2027-11',
        unitPrice: 3600,
        quantity: 2,
        selectedUnitName: 'Pack',
        unitMultiplier: 10,
        discountPercent: 0,
        subtotal: 7200,
        isPrescriptionRequired: true,
        availableStock: 100,
        isFefoRecommended: true
      },
      {
        productId: 'sample_2',
        productName: 'Paracetamol 500mg',
        dosageForm: 'Tablet',
        strength: '500mg',
        batchId: 'b2',
        batchNumber: 'PND-2025-772',
        expiryDate: '2026-11',
        unitPrice: 450,
        quantity: 1,
        selectedUnitName: 'Strip',
        unitMultiplier: 10,
        discountPercent: 0,
        subtotal: 450,
        isPrescriptionRequired: false,
        availableStock: 200,
        isFefoRecommended: true
      }
    ],
    subtotal: 7650,
    discountTotal: 380,
    taxTotal: 545.25,
    total: 7815.25,
    payments: [{ method: 'CASH', amount: 8000 }],
    changeDue: 184.75,
    hasPrescriptionDrugs: true,
    prescription: {
      prescriberName: 'Dr. Kelechi Nnamdi',
      prescriberLicense: 'MDCN-44109',
      patientName: 'Chief Olatunji Williams',
      verifiedByPharmacistId: currentUser.id,
      verifiedByPharmacistName: currentUser.name
    },
    status: 'COMPLETED'
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Configuration Controls (Left) */}
      <div className="lg:col-span-6 space-y-6">
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="flex justify-between items-center pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center space-x-2">
                <Receipt className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                <span>Printer Configuration & Receipt Layout</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Thermal roll slips (58mm, 80mm) and Standard A4 institutional invoices.
              </p>
            </div>
            <button
              type="button"
              onClick={triggerSamplePrint}
              className="px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl font-bold flex items-center space-x-1.5 shadow text-xs transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Test Receipt</span>
            </button>
          </div>

          {/* Target Paper Format Switcher */}
          <div>
            <label className="font-semibold block mb-2 text-xs text-slate-700 dark:text-slate-300">
              Active Target Paper Format
            </label>
            <div className="grid grid-cols-3 gap-2 font-bold text-center">
              {[
                { size: '58mm' as ReceiptPaperSize, label: '58mm Thermal', sub: 'Compact Mobile Slip' },
                { size: '80mm' as ReceiptPaperSize, label: '80mm Thermal', sub: 'Standard POS Counter' },
                { size: 'A4' as ReceiptPaperSize, label: 'Standard A4', sub: 'Institutional Invoice' },
              ].map(item => (
                <button
                  key={item.size}
                  type="button"
                  onClick={() => handleSavePrinter({ paperSize: item.size })}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    printerForm.paperSize === item.size
                      ? 'bg-brand-50 border-brand-500 text-brand-800 dark:bg-brand-950 dark:border-brand-600 dark:text-brand-300 ring-2 ring-brand-400'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                  }`}
                >
                  <span className="block text-xs">{item.label}</span>
                  <span className="block text-[10px] font-normal text-slate-500">{item.sub}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Section 1: Header & Pharmacy Identity */}
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="font-bold text-xs uppercase tracking-wider text-brand-700 dark:text-brand-400 block">
              1. Pharmacy Branding & Contact Details
            </span>
            
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showLogo}
                  onChange={e => handleSavePrinter({ showLogo: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Logo Badge</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showPharmacyName !== false}
                  onChange={e => handleSavePrinter({ showPharmacyName: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Pharmacy Name</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showAddress !== false}
                  onChange={e => handleSavePrinter({ showAddress: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Address</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showPhone !== false}
                  onChange={e => handleSavePrinter({ showPhone: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Phone Number</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showTaxId !== false}
                  onChange={e => handleSavePrinter({ showTaxId: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show TIN / Tax ID</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showPremisesLicense}
                  onChange={e => handleSavePrinter({ showPremisesLicense: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Premises License</span>
              </label>
            </div>

            {/* Optional Custom Overrides */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-0.5">Receipt Pharmacy Title</label>
                <input
                  type="text"
                  placeholder={systemProfile.tradeName}
                  value={printerForm.customPharmacyName || ''}
                  onChange={e => handleSavePrinter({ customPharmacyName: e.target.value })}
                  className="w-full p-2 border rounded-lg bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-0.5">Receipt Phone Override</label>
                <input
                  type="text"
                  placeholder={systemProfile.phone}
                  value={printerForm.customPhone || ''}
                  onChange={e => handleSavePrinter({ customPhone: e.target.value })}
                  className="w-full p-2 border rounded-lg bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
                />
              </div>
            </div>

            <div className="pt-2">
              <div className="flex items-center justify-between mb-0.5">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Dispensary Physical Premises Address
                </label>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center space-x-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>Synced with Admin Profile</span>
                </span>
              </div>
              <textarea
                rows={2}
                placeholder="Dispensary premises street, city, state..."
                value={printerForm.customAddress !== undefined ? printerForm.customAddress : systemProfile.address}
                onChange={e => {
                  const val = e.target.value;
                  handleSavePrinter({ customAddress: val });
                  updateSystemProfile({ address: val });
                }}
                className="w-full p-2 border rounded-lg bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-emerald-500 font-medium"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                Any address saved here immediately updates the Dispensary Admin Profile, Receipt Canvas, and POS printouts.
              </span>
            </div>
          </div>

          {/* Section 2: Transaction Metadata */}
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="font-bold text-xs uppercase tracking-wider text-brand-700 dark:text-brand-400 block">
              2. Transaction Information
            </span>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showReceiptNumber !== false}
                  onChange={e => handleSavePrinter({ showReceiptNumber: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Receipt #</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showDateTime !== false}
                  onChange={e => handleSavePrinter({ showDateTime: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Date & Time</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showCashierName}
                  onChange={e => handleSavePrinter({ showCashierName: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Cashier Name</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showCustomerName}
                  onChange={e => handleSavePrinter({ showCustomerName: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Customer Name</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showSuperintendentName}
                  onChange={e => handleSavePrinter({ showSuperintendentName: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Superintendent</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showPrescriberInfo}
                  onChange={e => handleSavePrinter({ showPrescriberInfo: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Doctor (POM Block)</span>
              </label>
            </div>
          </div>

          {/* Section 3: Line Items & Expiry Details */}
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="font-bold text-xs uppercase tracking-wider text-brand-700 dark:text-brand-400 block">
              3. Medicine / Item Details
            </span>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showItemCode !== false}
                  onChange={e => handleSavePrinter({ showItemCode: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Item Code / SKU</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showPackagingUnit !== false}
                  onChange={e => handleSavePrinter({ showPackagingUnit: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Packaging Unit</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showUnitPrice !== false}
                  onChange={e => handleSavePrinter({ showUnitPrice: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Unit Price</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showBatchDetails}
                  onChange={e => handleSavePrinter({ showBatchDetails: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Batch Number</span>
              </label>

              {/* Independent Expiry Date Toggle */}
              <label className="flex items-center space-x-2 p-2 rounded-lg bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800 font-semibold text-brand-800 dark:text-brand-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showExpiryDate !== false}
                  onChange={e => handleSavePrinter({ showExpiryDate: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Expiry Date</span>
              </label>
            </div>
          </div>

          {/* Section 4: Totals & Mode of Payment */}
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="font-bold text-xs uppercase tracking-wider text-brand-700 dark:text-brand-400 block">
              4. Financials & Payment Methods
            </span>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {/* Mode of Payment Toggle */}
              <label className="flex items-center space-x-2 p-2 rounded-lg bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800 font-semibold text-brand-800 dark:text-brand-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showPaymentMode !== false}
                  onChange={e => handleSavePrinter({ showPaymentMode: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Mode of Payment</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showChangeDue !== false}
                  onChange={e => handleSavePrinter({ showChangeDue: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Change Due</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showSubtotal !== false}
                  onChange={e => handleSavePrinter({ showSubtotal: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Subtotal</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showDiscount !== false}
                  onChange={e => handleSavePrinter({ showDiscount: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Discount Line</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showTaxBreakdown}
                  onChange={e => handleSavePrinter({ showTaxBreakdown: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show Tax / VAT</span>
              </label>
            </div>
          </div>

          {/* Section 5: Header Note, Policies & Barcodes */}
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="font-bold text-xs uppercase tracking-wider text-brand-700 dark:text-brand-400 block">
              5. Footer Policies & Verification
            </span>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showBarcode}
                  onChange={e => handleSavePrinter({ showBarcode: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show 1D Barcode</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showQrCode}
                  onChange={e => handleSavePrinter({ showQrCode: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show QR Code</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.showPoweredBy}
                  onChange={e => handleSavePrinter({ showPoweredBy: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Show System Branding</span>
              </label>

              <label className="flex items-center space-x-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printerForm.autoCut}
                  onChange={e => handleSavePrinter({ autoCut: e.target.checked })}
                  className="rounded text-brand-600"
                />
                <span>Auto-Cut Paper</span>
              </label>
            </div>

            <div className="space-y-2 pt-1 text-xs">
              <div>
                <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">Receipt Header Note</label>
                <input
                  type="text"
                  value={printerForm.headerNote}
                  onChange={e => handleSavePrinter({ headerNote: e.target.value })}
                  className="w-full p-2 border rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1 text-slate-700 dark:text-slate-300">Receipt Refund & Clinical Disclaimer Footer</label>
                <textarea
                  value={printerForm.footerPolicy}
                  onChange={e => handleSavePrinter({ footerPolicy: e.target.value })}
                  className="w-full p-2 border rounded-xl bg-slate-50 dark:bg-slate-800 text-xs h-16 text-slate-800 dark:text-slate-200"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Live Visual Canvas Preview (Right) */}
      <div className="lg:col-span-6 flex flex-col items-center">
        <div className="w-full flex justify-between items-center mb-2 px-1">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center space-x-1.5">
            <FileText className="w-3.5 h-3.5 text-brand-600" />
            <span>Live Interactive Canvas Preview ({printerForm.paperSize})</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Simulated Paper DPI: 203</span>
        </div>

        {/* Paper Container */}
        <div
          id="printable-receipt-canvas"
          className={`bg-white text-slate-900 p-5 rounded-lg shadow-2xl border border-slate-300 font-mono transition-all duration-300 ${
            printerForm.paperSize === '58mm'
              ? 'w-[280px] text-[11px] print-58mm'
              : printerForm.paperSize === '80mm'
              ? 'w-[360px] text-xs print-80mm'
              : 'w-full max-w-[560px] text-xs p-8 print-a4'
          }`}
        >
          {/* Watermark in Demo Mode */}
          {operatingMode === 'DEMO' && (
            <div className="border-2 border-dashed border-amber-600 text-amber-700 bg-amber-50 p-1.5 text-center font-bold text-[10px] mb-3 tracking-widest uppercase">
              *** TRAINING & DEMO RECEIPT - NOT FOR SALE ***
            </div>
          )}

          {/* Header */}
          <div className="text-center space-y-1 border-b border-dashed border-slate-400 pb-3">
            {printerForm.showLogo && (
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white mx-auto flex items-center justify-center font-bold text-sm mb-1">
                G+
              </div>
            )}
            {printerForm.showPharmacyName !== false && (
              <h4 className="font-extrabold text-sm uppercase">
                {printerForm.customPharmacyName || systemProfile.tradeName}
              </h4>
            )}
            {printerForm.showAddress !== false && (
              isEditingCanvasAddress ? (
                <div className="my-1.5 p-2 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 rounded-lg text-left space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                    <span>Edit Receipt Address:</span>
                    <span className="text-[9px] font-normal text-slate-500">Syncs to Admin Profile</span>
                  </div>
                  <textarea
                    rows={2}
                    value={canvasAddressDraft}
                    onChange={e => setCanvasAddressDraft(e.target.value)}
                    className="w-full p-1.5 border rounded bg-white dark:bg-slate-900 text-[10px] text-slate-900 dark:text-white font-sans focus:ring-1 focus:ring-emerald-500"
                    placeholder="Enter dispensary premises address..."
                    autoFocus
                  />
                  <div className="flex justify-end space-x-1.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setIsEditingCanvasAddress(false)}
                      className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-300 rounded font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = canvasAddressDraft.trim();
                        handleSavePrinter({ customAddress: next });
                        updateSystemProfile({ address: next });
                        setIsEditingCanvasAddress(false);
                        toast.success('Address updated on receipts and Admin Profile!', 'Address Synchronized');
                      }}
                      className="px-2.5 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold flex items-center space-x-1 shadow-sm"
                    >
                      <Check className="w-3 h-3" />
                      <span>Save Address</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => {
                    setCanvasAddressDraft(printerForm.customAddress !== undefined ? printerForm.customAddress : systemProfile.address);
                    setIsEditingCanvasAddress(true);
                  }}
                  className="group relative cursor-pointer hover:bg-emerald-100/70 dark:hover:bg-emerald-950/40 rounded px-1.5 py-0.5 transition inline-block max-w-full"
                  title="Click to edit dispensary address directly on canvas"
                >
                  <p className="text-[10px] text-slate-600 dark:text-slate-400">
                    {printerForm.customAddress || systemProfile.address}
                  </p>
                  <span className="opacity-0 group-hover:opacity-100 absolute -top-3.5 right-0 bg-emerald-600 text-white text-[9px] font-bold px-1.5 py-0.2 rounded shadow transition flex items-center space-x-0.5 pointer-events-none z-10">
                    <Edit3 className="w-2.5 h-2.5" />
                    <span>Edit</span>
                  </span>
                </div>
              )
            )}
            {printerForm.showPhone !== false && (
              <p className="text-[10px] text-slate-600">Tel: {printerForm.customPhone || systemProfile.phone}</p>
            )}
            {printerForm.showTaxId !== false && (
              <p className="text-[10px] text-slate-600">TIN: {printerForm.customTaxId || systemProfile.taxIdentificationNumber}</p>
            )}
            {printerForm.showPremisesLicense && (
              <p className="text-[10px] text-slate-700 font-bold">Premises Reg: {printerForm.customPremisesLicense || systemProfile.premisesLicense}</p>
            )}
            {printerForm.showHeaderNote !== false && printerForm.headerNote && (
              <p className="text-[9px] text-slate-500 italic mt-0.5">{printerForm.headerNote}</p>
            )}
          </div>

          {/* Receipt Metadata */}
          <div className="py-2.5 border-b border-dashed border-slate-400 space-y-0.5 text-[11px]">
            {printerForm.showReceiptNumber !== false && (
              <div className="flex justify-between">
                <span>Receipt #:</span>
                <span className="font-bold">REC-20260920-001</span>
              </div>
            )}
            {printerForm.showDateTime !== false && (
              <div className="flex justify-between">
                <span>Date & Time:</span>
                <span>2026-09-20 21:45</span>
              </div>
            )}
            {printerForm.showCashierName && (
              <div className="flex justify-between">
                <span>Cashier:</span>
                <span>{currentUser.name}</span>
              </div>
            )}
            {printerForm.showCustomerName && (
              <div className="flex justify-between">
                <span>Customer:</span>
                <span>Walk-In Patient</span>
              </div>
            )}
            {printerForm.showSuperintendentName && (
              <div className="flex justify-between">
                <span>Superintendent:</span>
                <span>{systemProfile.superintendentName}</span>
              </div>
            )}
          </div>

          {/* Line Items */}
          <div className="py-2.5 border-b border-dashed border-slate-400 space-y-2">
            <div className="flex justify-between font-bold text-[11px] pb-1 border-b border-slate-200">
              <span>Item & Description</span>
              <span>Amount</span>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between">
                <div>
                  <p className="font-bold">
                    Amoxicillin 500mg
                    {printerForm.showPackagingUnit !== false && ' (x2 Pack)'}
                  </p>
                  {printerForm.showItemCode !== false && (
                    <p className="text-[9px] text-slate-400 font-mono">SKU: AMX-500-CAP</p>
                  )}
                  {(printerForm.showBatchDetails || printerForm.showExpiryDate !== false) && (
                    <p className="text-[9px] text-slate-500">
                      {printerForm.showBatchDetails && 'Batch: AMX-2026-01'}
                      {printerForm.showBatchDetails && printerForm.showExpiryDate !== false && ' • '}
                      {printerForm.showExpiryDate !== false && 'Exp: 2027-11'}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  {printerForm.showUnitPrice !== false && (
                    <p className="text-[9px] text-slate-400 font-mono">2 @ {formatCurrency(3600)}</p>
                  )}
                  <span className="font-bold">{formatCurrency(7200)}</span>
                </div>
              </div>

              <div className="flex justify-between">
                <div>
                  <p className="font-bold">
                    Paracetamol 500mg
                    {printerForm.showPackagingUnit !== false && ' (x1 Strip)'}
                  </p>
                  {printerForm.showItemCode !== false && (
                    <p className="text-[9px] text-slate-400 font-mono">SKU: PARA-500-TAB</p>
                  )}
                  {(printerForm.showBatchDetails || printerForm.showExpiryDate !== false) && (
                    <p className="text-[9px] text-slate-500">
                      {printerForm.showBatchDetails && 'Batch: PND-2025-772'}
                      {printerForm.showBatchDetails && printerForm.showExpiryDate !== false && ' • '}
                      {printerForm.showExpiryDate !== false && 'Exp: 2026-11'}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  {printerForm.showUnitPrice !== false && (
                    <p className="text-[9px] text-slate-400 font-mono">1 @ {formatCurrency(450)}</p>
                  )}
                  <span className="font-bold">{formatCurrency(450)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Financial Totals */}
          <div className="py-2 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
            {printerForm.showSubtotal !== false && (
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>{formatCurrency(7650)}</span>
              </div>
            )}
            {printerForm.showDiscount !== false && (
              <div className="flex justify-between text-emerald-700">
                <span>Bulk Pack Discount:</span>
                <span>-{formatCurrency(380)}</span>
              </div>
            )}
            {printerForm.showTaxBreakdown && (
              <div className="flex justify-between">
                <span>VAT ({systemProfile.defaultVatPercent}%):</span>
                <span>{formatCurrency(545.25)}</span>
              </div>
            )}
            <div className="flex justify-between font-extrabold text-sm pt-1 border-t border-slate-300">
              <span>TOTAL PAID:</span>
              <span>{formatCurrency(7815.25)}</span>
            </div>

            {/* Mode of Payment & Change Due */}
            {printerForm.showPaymentMode !== false && (
              <div className="flex justify-between text-[10px] text-slate-700 pt-0.5 font-medium">
                <span>Mode of Payment:</span>
                <span className="font-bold">CASH ({formatCurrency(8000)})</span>
              </div>
            )}

            {printerForm.showChangeDue !== false && (
              <div className="flex justify-between text-[10px] text-slate-600">
                <span>Change Due:</span>
                <span className="font-bold text-emerald-700">{formatCurrency(184.75)}</span>
              </div>
            )}
          </div>

          {/* Prescription MDCN Block */}
          {printerForm.showPrescriberInfo && (
            <div className="py-2 border-b border-dashed border-slate-400 text-[10px] space-y-0.5">
              <span className="font-bold block uppercase text-[9px] text-slate-500">Verified Prescription (POM)</span>
              <div className="flex justify-between">
                <span>Doctor: Dr. Kelechi Nnamdi</span>
                <span className="font-mono">MDCN-44109</span>
              </div>
              <p className="text-slate-500">Patient: Chief Olatunji Williams (Age: 68)</p>
            </div>
          )}

          {/* Footer Policy */}
          <div className="text-center pt-3 space-y-2">
            {printerForm.showFooterPolicy && (
              <p className="text-[9px] text-slate-600 leading-tight">{printerForm.footerPolicy}</p>
            )}

            {/* QR Code & Barcode */}
            <div className="flex items-center justify-center space-x-4 pt-1">
              {printerForm.showQrCode && (
                <div className="flex flex-col items-center">
                  <div className="p-1 border border-slate-400 rounded bg-white">
                    <QrCode className="w-10 h-10 text-slate-900" />
                  </div>
                  <span className="text-[8px] text-slate-400 mt-0.5">Scan to Verify</span>
                </div>
              )}

              {printerForm.showBarcode && (
                <div className="flex flex-col items-center">
                  <Barcode className="w-28 h-8 text-slate-900" />
                  <span className="font-mono text-[8px] text-slate-500">REC-20260920-001</span>
                </div>
              )}
            </div>

            {printerForm.showPoweredBy && (
              <p className="text-[8px] text-slate-400 font-bold uppercase tracking-widest pt-1">
                {printerForm.poweredByText || 'Powered by GreenlifeAI Dispensary Engine'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Print Portal for Test Receipt */}
      <PrintPortal>
        <ThermalReceipt sale={sampleTestSale} configOverride={printerForm} />
      </PrintPortal>
    </div>
  );
};
