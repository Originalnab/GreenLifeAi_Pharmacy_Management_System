import { PrinterConfig, ReceiptPaperSize, Sale, SystemProfile } from '../types';

interface PaperLayout {
  pageWidth: number;
  fixedHeight: number | null;
  minHeight: number;
  marginX: number;
  marginY: number;
  maxChars: number;
  baseSize: number;
  headerSize: number;
  totalSize: number;
  smallSize: number;
  lineHeight: number;
}

const PAPER_LAYOUTS: Record<ReceiptPaperSize, PaperLayout> = {
  '58mm': {
    pageWidth: 164.41, // 58mm in pt
    fixedHeight: null,
    minHeight: 220,
    marginX: 8,
    marginY: 16,
    maxChars: 30,
    baseSize: 7,
    headerSize: 8.5,
    totalSize: 8,
    smallSize: 6.5,
    lineHeight: 9.5,
  },
  '80mm': {
    pageWidth: 226.77, // 80mm in pt
    fixedHeight: null,
    minHeight: 260,
    marginX: 12,
    marginY: 20,
    maxChars: 40,
    baseSize: 8,
    headerSize: 10,
    totalSize: 9,
    smallSize: 7,
    lineHeight: 11,
  },
  A4: {
    pageWidth: 595.28, // 210mm in pt
    fixedHeight: 841.89, // 297mm in pt
    minHeight: 841.89,
    marginX: 42,
    marginY: 42,
    maxChars: 84,
    baseSize: 10,
    headerSize: 14,
    totalSize: 12,
    smallSize: 9,
    lineHeight: 14.5,
  },
};

/**
 * Escapes special PDF literal string characters and strips non-WinAnsi characters.
 */
function pdfEscape(text: string): string {
  return String(text || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Wraps a string to a maximum character width without breaking words unnecessarily.
 */
function wrapText(text: string, maxChars: number): string[] {
  const clean = String(text || '').trim();
  const limit = Math.max(8, maxChars);
  if (clean.length <= limit) return [clean];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w.slice(0, limit);
    } else if ((current + ' ' + w).length <= limit) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w.slice(0, limit);
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Builds valid PDF 1.4 document string sized to printerConfig.paperSize ('58mm' | '80mm' | 'A4').
 */
export function buildReceiptPdf(
  sale: Sale,
  printerConfig: PrinterConfig,
  systemProfile: SystemProfile,
  formatCurrency: (amount: number) => string,
  options?: { isReprint?: boolean; isDemo?: boolean }
): { pdf: string; paperSize: ReceiptPaperSize; pageWidth: number; pageHeight: number } {
  const paperSize: ReceiptPaperSize =
    printerConfig?.paperSize && PAPER_LAYOUTS[printerConfig.paperSize]
      ? printerConfig.paperSize
      : '80mm';
  const layout = PAPER_LAYOUTS[paperSize];

  const fmt = (val: number): string => {
    const raw = formatCurrency(val || 0);
    return raw.replace(/₵/g, 'GHS ').replace(/\s+/g, ' ').trim();
  };

  type PdfLine = { text: string; bold?: boolean; align?: 'left' | 'center' | 'right'; size?: number; gapAfter?: number };
  const lines: PdfLine[] = [];

  const maxChars = layout.maxChars;
  const divider = '-'.repeat(maxChars);
  const padLR = (left: string, right: string, width = maxChars): string => {
    const r = right.slice(0, Math.max(1, width - 2));
    const lMax = Math.max(1, width - r.length - 1);
    const l = left.slice(0, lMax);
    const spaces = Math.max(1, width - l.length - r.length);
    return l + ' '.repeat(spaces) + r;
  };

  if (options?.isDemo) {
    lines.push({ text: '*** TRAINING / DEMO RECEIPT ***', bold: true, align: 'center', size: layout.baseSize, gapAfter: 4 });
  }
  if (options?.isReprint) {
    lines.push({ text: '*** DUPLICATE / REPRINT COPY ***', bold: true, align: 'center', size: layout.baseSize, gapAfter: 4 });
  }

  const headerWrap = Math.max(16, Math.floor(maxChars * 0.8));
  const bodyWrap = Math.max(20, maxChars - 2);

  // Header
  if (printerConfig.showPharmacyName !== false) {
    const name = (printerConfig.customPharmacyName || systemProfile.branchName || systemProfile.tradeName || 'GreenlifeAI Pharmacy').toUpperCase();
    wrapText(name, headerWrap).forEach(l => lines.push({ text: l, bold: true, align: 'center', size: layout.headerSize }));
  }
  if (printerConfig.showAddress !== false && (printerConfig.customAddress || systemProfile.address)) {
    wrapText(printerConfig.customAddress || systemProfile.address, bodyWrap).forEach(l => lines.push({ text: l, align: 'center', size: layout.baseSize }));
  }
  if (printerConfig.showPhone !== false && (printerConfig.customPhone || systemProfile.phone)) {
    lines.push({ text: `Tel: ${printerConfig.customPhone || systemProfile.phone}`, align: 'center', size: layout.baseSize });
  }
  if (printerConfig.showTaxId !== false && (printerConfig.customTaxId || systemProfile.taxIdentificationNumber)) {
    lines.push({ text: `TIN: ${printerConfig.customTaxId || systemProfile.taxIdentificationNumber}`, align: 'center', size: layout.baseSize });
  }
  if (printerConfig.showPremisesLicense !== false && (printerConfig.customPremisesLicense || systemProfile.premisesLicense)) {
    lines.push({ text: `Lic: ${printerConfig.customPremisesLicense || systemProfile.premisesLicense}`, bold: true, align: 'center', size: layout.baseSize });
  }

  lines.push({ text: divider, size: layout.baseSize, gapAfter: 2 });

  // Metadata
  if (printerConfig.showReceiptNumber !== false) {
    lines.push({ text: padLR('Receipt #:', sale.receiptNumber), bold: true, size: layout.baseSize });
  }
  if (printerConfig.showDateTime !== false) {
    lines.push({ text: padLR('Date:', (sale.createdAt || '').slice(0, 19)), size: layout.baseSize });
  }
  if (printerConfig.showCashierName !== false) {
    lines.push({ text: padLR('Cashier:', sale.cashierName || 'Staff'), size: layout.baseSize });
  }
  if (printerConfig.showCustomerName !== false) {
    lines.push({ text: padLR('Customer:', sale.customerName || 'Walk-in Patient'), size: layout.baseSize });
  }

  lines.push({ text: divider, size: layout.baseSize, gapAfter: 2 });
  lines.push({ text: padLR('ITEM (QTY x PRICE)', 'TOTAL'), bold: true, size: layout.baseSize });
  lines.push({ text: divider, size: layout.baseSize });

  const items = sale.items || [];
  items.forEach(item => {
    const qtyLabel = printerConfig.showPackagingUnit !== false && item.selectedUnitName
      ? `${item.quantity} ${item.selectedUnitName}`
      : `x${item.quantity}`;
    const lineTotal = fmt(Number(item.subtotal || item.quantity * item.unitPrice || 0));
    const nameLines = wrapText(`${item.productName} (${qtyLabel})`, maxChars - lineTotal.length - 1);
    nameLines.forEach((nl, idx) => {
      if (idx === 0) {
        lines.push({ text: padLR(nl, lineTotal), bold: true, size: layout.baseSize });
      } else {
        lines.push({ text: nl, bold: true, size: layout.baseSize });
      }
    });
    if (printerConfig.showUnitPrice !== false) {
      lines.push({
        text: `  ${item.quantity} @ ${fmt(item.unitPrice || 0)}${item.discountPercent > 0 ? ` (-${item.discountPercent}%)` : ''}`,
        size: layout.smallSize
      });
    }
    if ((printerConfig.showBatchDetails || printerConfig.showExpiryDate !== false) && (item.batchNumber || item.expiryDate)) {
      const parts: string[] = [];
      if (printerConfig.showBatchDetails && item.batchNumber) parts.push(`Batch: ${item.batchNumber}`);
      if (printerConfig.showExpiryDate !== false && item.expiryDate) parts.push(`Exp: ${item.expiryDate}`);
      if (parts.length > 0) lines.push({ text: `  ${parts.join(' | ')}`, size: layout.smallSize });
    }
  });

  lines.push({ text: divider, size: layout.baseSize, gapAfter: 2 });

  const computedSubtotal =
    sale.subtotal > 0
      ? sale.subtotal
      : items.reduce((s, it) => s + Number(it.subtotal || it.quantity * it.unitPrice || 0), 0);

  if (printerConfig.showSubtotal !== false) {
    lines.push({ text: padLR('Subtotal:', fmt(computedSubtotal)), size: layout.baseSize });
  }
  if (printerConfig.showDiscount !== false && sale.discountTotal > 0) {
    lines.push({ text: padLR('Discount:', `-${fmt(sale.discountTotal)}`), size: layout.baseSize });
  }
  if (printerConfig.showTaxBreakdown !== false) {
    lines.push({ text: padLR(`VAT (${systemProfile.defaultVatPercent}%):`, fmt(sale.taxTotal || 0)), size: layout.baseSize });
  }

  lines.push({ text: divider, size: layout.baseSize });
  lines.push({ text: padLR('TOTAL PAID:', fmt(sale.total)), bold: true, size: layout.totalSize, gapAfter: 2 });

  if (printerConfig.showPaymentMode !== false) {
    lines.push({ text: 'MODE OF PAYMENT:', bold: true, size: layout.smallSize });
    if (sale.payments && sale.payments.length > 0) {
      sale.payments.forEach(p => {
        lines.push({ text: padLR(`  ${p.method}:`, fmt(p.amount)), size: layout.baseSize });
      });
    } else {
      lines.push({ text: padLR(`  ${sale.paymentMethod || 'CASH'}:`, fmt(sale.total)), size: layout.baseSize });
    }
  }

  if (printerConfig.showChangeDue !== false) {
    lines.push({ text: padLR('Change Due:', fmt(sale.changeDue || 0)), bold: true, size: layout.baseSize });
  }

  if (printerConfig.showPrescriberInfo && sale.prescription) {
    lines.push({ text: divider, size: layout.baseSize });
    lines.push({ text: 'VERIFIED PRESCRIPTION (POM)', bold: true, size: layout.smallSize });
    lines.push({ text: `Doctor: ${sale.prescription.prescriberName} (${sale.prescription.prescriberLicense})`, size: layout.smallSize });
    lines.push({ text: `Patient: ${sale.prescription.patientName}`, size: layout.smallSize });
  }

  lines.push({ text: divider, size: layout.baseSize, gapAfter: 4 });

  if (printerConfig.showFooterPolicy !== false && printerConfig.footerPolicy) {
    wrapText(printerConfig.footerPolicy, bodyWrap).forEach(l => lines.push({ text: l, align: 'center', size: layout.smallSize }));
  }
  if (printerConfig.showBarcode) {
    lines.push({ text: `*${sale.receiptNumber}*`, bold: true, align: 'center', size: layout.baseSize, gapAfter: 2 });
  }
  if (printerConfig.showPoweredBy !== false) {
    lines.push({
      text: printerConfig.poweredByText || 'Powered by GreenlifeAI Dispensary Engine',
      align: 'center',
      size: layout.smallSize
    });
  }

  const pageWidth = layout.pageWidth;
  const pageHeight = layout.fixedHeight ?? Math.max(
    layout.minHeight,
    layout.marginY * 2 + lines.reduce((acc, l) => acc + layout.lineHeight + (l.gapAfter || 0), 0)
  );

  // Split lines into one or more pages (continuous 1-page for thermal rolls; paginated for A4)
  const pagesOps: string[][] = [[]];
  let y = pageHeight - layout.marginY;

  for (const l of lines) {
    if (layout.fixedHeight && y < layout.marginY) {
      pagesOps.push([]);
      y = pageHeight - layout.marginY;
    }
    const font = l.bold ? '/F2' : '/F1';
    const sz = l.size || layout.baseSize;
    const approxCharWidth = sz * 0.6;
    const textWidth = l.text.length * approxCharWidth;
    let x = layout.marginX;
    if (l.align === 'center') {
      x = Math.max(layout.marginX, (pageWidth - textWidth) / 2);
    } else if (l.align === 'right') {
      x = Math.max(layout.marginX, pageWidth - layout.marginX - textWidth);
    }
    pagesOps[pagesOps.length - 1].push(
      `BT ${font} ${sz} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${pdfEscape(l.text)}) Tj ET`
    );
    y -= layout.lineHeight + (l.gapAfter || 0);
  }

  // Object layout:
  // 1: Catalog, 2: Pages, 3: Courier, 4: Courier-Bold,
  // then per page: (5 + 2*i) Page, (6 + 2*i) Content stream
  const pageIds = pagesOps.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds}] /Count ${pagesOps.length} >>\nendobj\n`,
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>\nendobj\n',
  ];

  pagesOps.forEach((ops, i) => {
    const pageObjId = 5 + i * 2;
    const contentObjId = 6 + i * 2;
    const streamContent = ops.join('\n');
    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Contents ${contentObjId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>\nendobj\n`
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`
    );
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return { pdf, paperSize, pageWidth, pageHeight };
}

/**
 * Generates a PDF receipt matching printerConfig.paperSize ('58mm' | '80mm' | 'A4') and triggers browser download.
 */
export function downloadReceiptAsPdf(
  sale: Sale,
  printerConfig: PrinterConfig,
  systemProfile: SystemProfile,
  formatCurrency: (amount: number) => string,
  options?: { isReprint?: boolean; isDemo?: boolean }
): void {
  const { pdf, paperSize } = buildReceiptPdf(sale, printerConfig, systemProfile, formatCurrency, options);
  const blob = new Blob([pdf], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Receipt_${sale.receiptNumber || sale.id}_${paperSize}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
