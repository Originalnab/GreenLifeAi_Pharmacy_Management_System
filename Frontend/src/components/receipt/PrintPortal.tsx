import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface PrintPortalProps {
  children: React.ReactNode;
}

/**
 * Mounts printable content directly into #receipt-print-portal (a top-level sibling of #root)
 * so @media print can hide #root completely and print without modal/overflow/backdrop-filter clipping.
 */
export const PrintPortal: React.FC<PrintPortalProps> = ({ children }) => {
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let el = document.getElementById('receipt-print-portal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'receipt-print-portal';
      document.body.appendChild(el);
    }
    setPortalEl(el);
  }, []);

  if (!portalEl) return null;
  return createPortal(children, portalEl);
};
