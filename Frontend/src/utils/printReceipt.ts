import { ReceiptPaperSize } from '../types';

/**
 * Prints a specific DOM element (such as #printable-receipt or #printable-receipt-canvas)
 * inside an isolated offscreen iframe with full dimensions, visible paint state,
 * self-contained CSS, and afterprint cleanup so Chromium/Edge/Thermal printers
 * always receive the full rendered receipt.
 */
export function printReceiptElement(
  elementId: string,
  paperSize: ReceiptPaperSize = '80mm'
): void {
  const sourceEl = document.getElementById(elementId);
  if (!sourceEl) {
    window.print();
    return;
  }

  // Remove any leftover print iframe from a previous print job
  const prevIframe = document.getElementById('greenlife-print-iframe');
  if (prevIframe && prevIframe.parentNode) {
    prevIframe.parentNode.removeChild(prevIframe);
  }

  // Gather all active <style> and <link rel="stylesheet"> tags from the parent document
  const headNodes = Array.from(
    document.querySelectorAll('head style, head link[rel="stylesheet"]')
  );
  const stylesHtml = headNodes.map(node => node.outerHTML).join('\n');

  const widthCss =
    paperSize === '58mm'
      ? 'width: 54mm; max-width: 54mm; font-size: 10px; padding: 1mm 2mm;'
      : paperSize === 'A4'
      ? 'width: 190mm; max-width: 190mm; font-size: 12px; padding: 10mm 14mm;'
      : 'width: 76mm; max-width: 76mm; font-size: 11px; padding: 2mm 3mm;';

  const clone = sourceEl.cloneNode(true) as HTMLElement;
  clone.classList.remove('overflow-y-auto', 'shadow-inner', 'shadow-2xl', 'border-dashed');
  clone.style.maxHeight = 'none';
  clone.style.overflow = 'visible';

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <base href="${window.location.origin}/" />
    <title>Receipt Print</title>
    ${stylesHtml}
    <style>
      @page {
        margin: 2mm;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #000000 !important;
        height: auto !important;
        min-height: 0 !important;
        overflow: visible !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      #print-wrapper {
        ${widthCss}
        margin: 0 auto !important;
        background: #ffffff !important;
        color: #000000 !important;
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
        border: none !important;
        box-shadow: none !important;
      }
      #print-wrapper * {
        color: #000000 !important;
        visibility: visible !important;
      }
      /* Self-contained layout fallbacks so receipt never collapses even if external CSS is slow */
      #print-wrapper .flex { display: flex !important; }
      #print-wrapper .flex-col { flex-direction: column !important; }
      #print-wrapper .justify-between { justify-content: space-between !important; }
      #print-wrapper .justify-center { justify-content: center !important; }
      #print-wrapper .items-center { align-items: center !important; }
      #print-wrapper .items-start { align-items: flex-start !important; }
      #print-wrapper .text-center { text-align: center !important; }
      #print-wrapper .text-right { text-align: right !important; }
      #print-wrapper .font-bold { font-weight: 700 !important; }
      #print-wrapper .font-extrabold { font-weight: 800 !important; }
      #print-wrapper .uppercase { text-transform: uppercase !important; }
      #print-wrapper .italic { font-style: italic !important; }
      #print-wrapper .whitespace-nowrap { white-space: nowrap !important; }
      #print-wrapper .border-t { border-top: 1px solid #000000 !important; }
      #print-wrapper .border-b { border-bottom: 1px solid #000000 !important; }
      #print-wrapper .border-dashed { border-style: dashed !important; }
      #print-wrapper .border-dotted { border-style: dotted !important; }
      #print-wrapper img { max-width: 140px; max-height: 48px; margin: 0 auto 4px auto; display: block; }
      .no-print { display: none !important; }
    </style>
  </head>
  <body>
    <div id="print-wrapper">
      ${clone.outerHTML}
    </div>
  </body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.id = 'greenlife-print-iframe';
  iframe.setAttribute('aria-hidden', 'true');
  // IMPORTANT: Chromium will print blank if an iframe has width:0/height:0 or visibility:hidden!
  // Keep full dimensions offscreen with opacity:0 so Blink paints the document completely.
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '800px';
  iframe.style.height = '900px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document || iframe.contentDocument;
  if (!doc) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  let printed = false;
  const cleanup = () => {
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 1000);
  };

  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      const win = iframe.contentWindow;
      if (!win) {
        window.print();
        return;
      }
      win.addEventListener('afterprint', cleanup, { once: true });
      win.focus();
      win.print();
      // Fallback cleanup after 60s if browser doesn't fire afterprint
      setTimeout(cleanup, 60000);
    } catch (err) {
      console.error('Receipt print error:', err);
      window.print();
    }
  };

  iframe.onload = () => {
    setTimeout(triggerPrint, 200);
  };

  doc.open();
  doc.write(html);
  doc.close();

  // Safety fallback in case onload doesn't fire synchronously
  setTimeout(triggerPrint, 600);
}
