import React from 'react';
import { QrCode, Barcode } from 'lucide-react';
import { usePharmacy } from '../../context/PharmacyContext';
import { PrinterConfig, Sale } from '../../types';

interface ThermalReceiptProps {
  sale: Sale;
  isReprint?: boolean;
  configOverride?: PrinterConfig;
  id?: string;
}

export const ThermalReceipt: React.FC<ThermalReceiptProps> = ({
  sale,
  isReprint = false,
  configOverride,
  id
}) => {
  const { printerConfig: ctxConfig, systemProfile, operatingMode, formatCurrency, products } = usePharmacy();
  const cfg = configOverride || ctxConfig;

  const sizeClass =
    cfg.paperSize === '58mm'
      ? 'print-58mm'
      : cfg.paperSize === 'A4'
      ? 'print-a4'
      : 'print-80mm';

  const items = sale.items || [];
  const computedSubtotal =
    sale.subtotal > 0
      ? sale.subtotal
      : items.reduce((sum, it) => sum + Number(it.subtotal || (it.quantity * it.unitPrice) || 0), 0);

  return (
    <div
      id={id}
      className={`bg-white text-black p-3 font-mono text-[11px] leading-tight space-y-2 border border-dashed border-slate-300 ${sizeClass}`}
    >
      {/* Training Demo Watermark */}
      {operatingMode === 'DEMO' && (
        <div className="border border-dashed border-amber-600 text-amber-700 bg-amber-50 p-1 text-center font-bold text-[9px] mb-1 tracking-widest uppercase">
          *** TRAINING & DEMO RECEIPT - NOT FOR SALE ***
        </div>
      )}

      {/* Duplicate / Reprint Banner */}
      {isReprint && (
        <div className="border border-dashed border-purple-600 text-purple-800 bg-purple-50 p-1 text-center font-bold text-[9px] mb-1 tracking-widest uppercase">
          *** DUPLICATE / REPRINT RECEIPT COPY ***
        </div>
      )}

      {/* Pharmacy Branding & Header */}
      <div className="text-center space-y-0.5 pb-1">
        {cfg.showLogo && (
          systemProfile.logoUrl ? (
            <img
              src={systemProfile.logoUrl}
              alt="Dispensary Logo"
              className="max-h-12 max-w-[140px] mx-auto object-contain mb-1"
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-black text-white mx-auto flex items-center justify-center font-bold text-xs mb-1">
              G+
            </div>
          )
        )}
        {cfg.showPharmacyName !== false && (
          <p className="font-extrabold text-sm uppercase tracking-tight">
            {cfg.customPharmacyName || systemProfile.branchName || systemProfile.tradeName}
          </p>
        )}
        {cfg.showAddress !== false && (cfg.customAddress || systemProfile.address) && (
          <p className="text-[10px]">{cfg.customAddress || systemProfile.address}</p>
        )}
        {cfg.showPhone !== false && (cfg.customPhone || systemProfile.phone) && (
          <p className="text-[10px]">Tel: {cfg.customPhone || systemProfile.phone}</p>
        )}
        {cfg.showEmail && (cfg.customEmail || systemProfile.email) && (
          <p className="text-[9px]">{cfg.customEmail || systemProfile.email}</p>
        )}
        {cfg.showTaxId !== false && (cfg.customTaxId || systemProfile.taxIdentificationNumber) && (
          <p className="text-[9px]">TIN: {cfg.customTaxId || systemProfile.taxIdentificationNumber}</p>
        )}
        {cfg.showPremisesLicense !== false && (cfg.customPremisesLicense || systemProfile.premisesLicense) && (
          <p className="text-[9px] font-bold">
            Premises Lic: {cfg.customPremisesLicense || systemProfile.premisesLicense}
          </p>
        )}
        {cfg.showHeaderNote !== false && cfg.headerNote && (
          <p className="text-[8px] text-slate-600 italic">{cfg.headerNote}</p>
        )}
      </div>

      {/* Receipt Metadata */}
      <div className="border-t border-b border-dashed border-black py-1.5 text-[10px] space-y-0.5">
        {cfg.showReceiptNumber !== false && (
          <div className="flex justify-between">
            <span>Receipt #:</span>
            <span className="font-bold">{sale.receiptNumber}</span>
          </div>
        )}
        {cfg.showDateTime !== false && (
          <div className="flex justify-between">
            <span>Date:</span>
            <span>{sale.createdAt}</span>
          </div>
        )}
        {cfg.showCashierName !== false && (
          <div className="flex justify-between">
            <span>Cashier:</span>
            <span>{sale.cashierName || 'Staff'}</span>
          </div>
        )}
        {cfg.showCustomerName !== false && (
          <div className="flex justify-between">
            <span>Customer:</span>
            <span>{sale.customerName || 'Walk-in Patient'}</span>
          </div>
        )}
        {cfg.showSuperintendentName !== false && systemProfile.superintendentName && (
          <div className="flex justify-between">
            <span>Superintendent:</span>
            <span>{systemProfile.superintendentName}</span>
          </div>
        )}
      </div>

      {/* Line Items Header + Rows */}
      <div className="space-y-1.5 py-1 border-b border-dashed border-black">
        <div className="flex justify-between font-bold text-[10px] border-b border-dotted border-black/40 pb-1">
          <span>Item (Qty x Price)</span>
          <span>Total</span>
        </div>

        {items.map((item, i) => {
          const matchedProduct = products.find(p => p.id === item.productId);
          const lineTotal = Number(item.subtotal || (item.quantity * item.unitPrice) || 0);
          return (
            <div key={i} className="text-[10px] space-y-0.5">
              <div className="flex justify-between items-start gap-2 font-bold">
                <span className="break-words">
                  {item.productName}
                  {cfg.showPackagingUnit !== false && item.selectedUnitName
                    ? ` (${item.quantity} ${item.selectedUnitName})`
                    : ` (x${item.quantity})`}
                </span>
                <span className="whitespace-nowrap">{formatCurrency(lineTotal)}</span>
              </div>

              {cfg.showItemCode && matchedProduct?.sku && (
                <div className="text-[9px] text-slate-600">SKU: {matchedProduct.sku}</div>
              )}

              {cfg.showUnitPrice !== false && (
                <div className="text-[9px] text-slate-600">
                  {item.quantity} @ {formatCurrency(item.unitPrice || 0)}
                  {item.discountPercent > 0 ? ` (-${item.discountPercent}%)` : ''}
                </div>
              )}

              {(cfg.showBatchDetails || cfg.showExpiryDate !== false) && (item.batchNumber || item.expiryDate) && (
                <div className="text-[9px] text-slate-600">
                  {cfg.showBatchDetails && item.batchNumber && <span>Batch: {item.batchNumber}</span>}
                  {cfg.showBatchDetails && item.batchNumber && cfg.showExpiryDate !== false && item.expiryDate && <span> | </span>}
                  {cfg.showExpiryDate !== false && item.expiryDate && <span>Exp: {item.expiryDate}</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Financial Breakdown */}
      <div className="pt-1 text-[10px] space-y-0.5">
        {cfg.showSubtotal !== false && (
          <div className="flex justify-between">
            <span>Subtotal:</span>
            <span>{formatCurrency(computedSubtotal)}</span>
          </div>
        )}
        {cfg.showDiscount !== false && sale.discountTotal > 0 && (
          <div className="flex justify-between">
            <span>Discount:</span>
            <span>-{formatCurrency(sale.discountTotal)}</span>
          </div>
        )}
        {cfg.showTaxBreakdown !== false && (
          <div className="flex justify-between">
            <span>VAT ({systemProfile.defaultVatPercent}%):</span>
            <span>{formatCurrency(sale.taxTotal || 0)}</span>
          </div>
        )}
        <div className="flex justify-between font-extrabold text-xs pt-1 border-t border-black">
          <span>TOTAL PAID:</span>
          <span>{formatCurrency(sale.total)}</span>
        </div>

        {/* Mode of Payment */}
        {cfg.showPaymentMode !== false && (
          <div className="border-t border-dotted border-black/40 pt-1 my-0.5">
            <div className="font-bold text-[9px] uppercase">Mode of Payment:</div>
            {sale.payments && sale.payments.length > 0 ? (
              sale.payments.map((p, idx) => (
                <div key={idx} className="flex justify-between text-[10px] pl-1">
                  <span className="capitalize">{p.method.toLowerCase().replace('_', ' ')}:</span>
                  <span>{formatCurrency(p.amount)}</span>
                </div>
              ))
            ) : (
              <div className="flex justify-between text-[10px] pl-1">
                <span>{sale.paymentMethod || 'CASH'}:</span>
                <span>{formatCurrency(sale.total)}</span>
              </div>
            )}
          </div>
        )}

        {cfg.showChangeDue !== false && (
          <div className="flex justify-between text-[10px]">
            <span>Change Due:</span>
            <span className="font-bold">{formatCurrency(sale.changeDue || 0)}</span>
          </div>
        )}
      </div>

      {/* Prescription Info (POM) */}
      {cfg.showPrescriberInfo && sale.prescription && (
        <div className="border-t border-dashed border-black pt-1.5 text-[9px] space-y-0.5">
          <div className="font-bold uppercase">Verified Prescription (POM)</div>
          <div className="flex justify-between">
            <span>Doctor: {sale.prescription.prescriberName}</span>
            <span>{sale.prescription.prescriberLicense}</span>
          </div>
          <div>Patient: {sale.prescription.patientName}</div>
        </div>
      )}

      {/* Barcode, QR Code & Safety Footer */}
      <div className="text-center pt-2 border-t border-dashed border-black/40 space-y-1.5">
        {cfg.showFooterPolicy !== false && cfg.footerPolicy && (
          <p className="text-[9px] leading-tight">{cfg.footerPolicy}</p>
        )}

        {(cfg.showQrCode || cfg.showBarcode) && (
          <div className="flex items-center justify-center space-x-3 pt-1">
            {cfg.showQrCode && (
              <div className="flex flex-col items-center">
                <div className="p-0.5 border border-black rounded bg-white">
                  <QrCode className="w-8 h-8 text-black" />
                </div>
                <span className="text-[7px]">Verify</span>
              </div>
            )}
            {cfg.showBarcode && (
              <div className="flex flex-col items-center">
                <Barcode className="w-24 h-6 text-black" />
                <span className="font-mono text-[8px] tracking-wider">*{sale.receiptNumber}*</span>
              </div>
            )}
          </div>
        )}

        {cfg.showPoweredBy !== false && (
          <p className="text-[8px] text-slate-600 font-bold uppercase tracking-widest pt-1">
            {cfg.poweredByText || 'Powered by GreenlifeAI Dispensary Engine'}
          </p>
        )}
      </div>
    </div>
  );
};
