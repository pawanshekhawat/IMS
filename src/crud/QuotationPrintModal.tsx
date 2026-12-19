import React, { useState } from 'react';
import { Printer, MessageCircle, Copy, Check, Download } from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import type { Quotation } from '../types';

interface QuotationPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotation: Quotation | null;
}

export const QuotationPrintModal: React.FC<QuotationPrintModalProps> = ({
  isOpen,
  onClose,
  quotation,
}) => {
  const [copied, setCopied] = useState(false);

  if (!quotation) return null;

  const storeProfile = (() => {
    try {
      const stored = localStorage.getItem('store_profile');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.address && (parsed.address.includes('Dehradun') || parsed.address.includes('Rajpur Road'))) {
          parsed.address = 'Shivam Heights, Ramlila Maidan, Tilak Nagar, Sikar, Rajasthan 332001';
        }
        return parsed;
      }
    } catch {
      // ignore
    }
    return {
      name: 'GARHWAL LIGHTS',
      tagline: 'Architectural & Decorative Lighting Showroom',
      address: 'Shivam Heights, Ramlila Maidan, Tilak Nagar, Sikar, Rajasthan 332001',
      gstin: '05AAACG1234F1Z8',
      phone: '+91 98970 12345',
      email: 'contact@garhwallights.in',
    };
  })();

  const cleanStoreName =
    (storeProfile.name || 'Garhwal Lights')
      .replace(/\s*-\s*Retail\s*&\s*Showroom/gi, '')
      .replace(/\s*-\s*Retail\s*Showroom/gi, '')
      .replace(/\s*Retail\s*&\s*Showroom/gi, '')
      .replace(/\s*Retail\s*Showroom/gi, '')
      .trim() || 'Garhwal Lights';

  const formatCurrency = (amount: number) => {
    const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
    return rounded % 1 === 0
      ? rounded.toLocaleString('en-IN')
      : rounded.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const formattedDate = new Date(quotation.createdAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const formattedValidUntil = quotation.validUntil
    ? new Date(`${quotation.validUntil}T00:00:00`).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '15 Days from Issue';

  const handleSavePdfOrPrint = () => {
    const prevTitle = document.title;
    const safeCustomer = (quotation.customerName || 'Customer').replace(/[^a-zA-Z0-9_-]+/g, '_');
    document.title = `Quotation_${quotation.quoteNumber}_${safeCustomer}`;
    document.body.classList.add('printing-modal');
    const cleanup = () => {
      document.body.classList.remove('printing-modal');
      document.title = prevTitle;
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1000);
  };

  const buildShareText = () => {
    const lines: string[] = [
      `*${cleanStoreName} — PRICE QUOTATION*`,
      `Quote No: *${quotation.quoteNumber}* | Date: ${formattedDate}`,
      `Valid Till: ${formattedValidUntil}`,
      `For: *${quotation.customerName}*${quotation.referenceTitle ? ` (${quotation.referenceTitle})` : ''}`,
      '',
      '*Estimated Items:*',
    ];
    quotation.items.forEach((item, idx) => {
      lines.push(
        `${idx + 1}. ${item.productName} — ${item.quantity} ${item.unit} × ₹${formatCurrency(item.unitPrice)} = *₹${formatCurrency(item.total)}*`
      );
    });
    lines.push('');
    lines.push(`Subtotal: ₹${formatCurrency(quotation.subtotal)}`);
    if (quotation.discountAmount > 0) {
      lines.push(`Discount: -₹${formatCurrency(quotation.discountAmount)}`);
    }
    if (quotation.taxMode === 'added' && quotation.taxAmount > 0) {
      lines.push(`GST (${quotation.taxRate}%): ₹${formatCurrency(quotation.taxAmount)}`);
    } else if (quotation.taxMode === 'included' && quotation.taxAmount > 0) {
      lines.push(`(Includes ${quotation.taxRate}% GST: ₹${formatCurrency(quotation.taxAmount)})`);
    }
    lines.push(`*Total Estimate: ₹${formatCurrency(quotation.grandTotal)}*`);
    if (quotation.notes) {
      lines.push(`Notes: ${quotation.notes}`);
    }
    lines.push('');
    lines.push(`Contact: ${storeProfile.phone || '+91 98970 12345'}`);
    return lines.join('\n');
  };

  const handleCopySummary = () => {
    navigator.clipboard?.writeText(buildShareText());
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSendWhatsApp = () => {
    const digits = (quotation.customerPhone || '').replace(/\D/g, '');
    const phoneParam = digits.length === 10 ? `91${digits}` : digits;
    const text = encodeURIComponent(buildShareText());
    const url = phoneParam
      ? `https://wa.me/${phoneParam}?text=${text}`
      : `https://wa.me/?text=${text}`;
    window.open(url, '_blank');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Quotation / Estimate PDF Preview"
      subtitle={`Quote #${quotation.quoteNumber} • ${quotation.customerName}`}
      maxWidth="840px"
      footer={
        <div style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap',
        }}>
          <Button variant="outlined" size="md" onClick={onClose} type="button">
            Close
          </Button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Button
              variant="outlined"
              size="md"
              icon={copied ? <Check size={15} /> : <Copy size={15} />}
              onClick={handleCopySummary}
              type="button"
            >
              {copied ? 'Copied Text!' : 'Copy Summary'}
            </Button>

            <Button
              variant="secondary"
              size="md"
              icon={<MessageCircle size={15} />}
              onClick={handleSendWhatsApp}
              type="button"
            >
              Send via WhatsApp
            </Button>

            <Button
              variant="tertiary"
              size="md"
              icon={<Download size={16} />}
              onClick={handleSavePdfOrPrint}
              type="button"
              style={{ fontWeight: 800 }}
            >
              Save PDF / Print
            </Button>
          </div>
        </div>
      }
    >
      {/* Hint Bar */}
      <div className="no-print" style={{
        padding: '8px 14px',
        borderRadius: '8px',
        backgroundColor: '#ECFDF5',
        border: '1px solid #A7F3D0',
        fontSize: '12px',
        color: '#065F46',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
      }}>
        <span>
          Click <strong>Save PDF / Print</strong> and choose <strong>"Save as PDF"</strong> or <strong>"Microsoft Print to PDF"</strong> to save the PDF file and share it with the purchaser.
        </span>
        <Printer size={15} />
      </div>

      {/* Printable A4 Quotation (supports multi-page printing with repeating headers & page margins) */}
      <div className="printable-area" style={{ color: '#111827', fontSize: '13px', lineHeight: '1.4' }}>
        <table className="print-page-frame">
          <thead>
            <tr><td><div className="print-page-spacer" /></td></tr>
          </thead>
          <tfoot>
            <tr><td><div className="print-page-spacer" /></td></tr>
          </tfoot>
          <tbody>
            <tr>
              <td>
        <div className="print-paper-sheet" style={{
          border: '1px solid #E5E7EB',
          borderRadius: '8px',
          padding: '28px',
          backgroundColor: '#FFFFFF',
        }}>
          {/* Header */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            borderBottom: '2px solid #064D3D',
            paddingBottom: '16px',
          }}>
            <div>
              <img
                src="/garhwal-lights-logo-landscape-trns.png"
                alt="Garhwal Lights"
                style={{ height: '78px', maxWidth: '280px', objectFit: 'contain', display: 'block', marginBottom: '6px' }}
              />
              <p style={{ fontSize: '12px', fontWeight: 600, color: '#4B5563', margin: '2px 0 0 0' }}>
                {storeProfile.tagline || 'Architectural & Decorative Lighting Showroom'}
              </p>
              <p style={{ fontSize: '11px', color: '#6B7280', margin: '2px 0 0 0' }}>
                {storeProfile.address || 'Shivam Heights, Ramlila Maidan, Tilak Nagar, Sikar, Rajasthan 332001'}
              </p>
              <p style={{ fontSize: '11px', color: '#6B7280', margin: '2px 0 0 0' }}>
                {quotation.taxMode !== 'none' ? `GSTIN: ${storeProfile.gstin || '05AAACG1234F1Z8'} | ` : ''}
                Phone: {storeProfile.phone || '+91 98970 12345'}
              </p>
            </div>

            <div style={{ textAlign: 'right' }}>
              <span style={{
                display: 'inline-block',
                backgroundColor: '#064D3D',
                color: '#FFFFFF',
                padding: '5px 14px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
              }}>
                Quotation / Estimate
              </span>
              <p style={{ fontSize: '14px', fontWeight: 800, margin: '8px 0 2px 0', color: '#064D3D' }}>
                {quotation.quoteNumber}
              </p>
              <p style={{ fontSize: '11px', color: '#4B5563', margin: 0 }}>
                Issue Date: <strong>{formattedDate}</strong>
              </p>
              <p style={{ fontSize: '11px', color: '#B45309', margin: '2px 0 0 0', fontWeight: 700 }}>
                Valid Until: {formattedValidUntil}
              </p>
            </div>
          </div>

          {/* Prepared For / Purchaser Details */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '16px 0',
            borderBottom: '1px solid #E5E7EB',
            gap: '16px',
          }}>
            <div>
              <span style={{ fontSize: '11px', textTransform: 'uppercase', color: '#9CA3AF', fontWeight: 700 }}>
                Quotation Prepared For (Purchaser / Customer):
              </span>
              <p style={{ fontSize: '15px', fontWeight: 800, margin: '2px 0 0 0', color: '#111827' }}>
                {quotation.customerName}
              </p>
              {quotation.customerAddress && (
                <p style={{ fontSize: '11px', color: '#6B7280', margin: '2px 0 0 0' }}>
                  {quotation.customerAddress}
                </p>
              )}
              {(quotation.customerPhone || quotation.customerEmail || (quotation.taxMode !== 'none' && quotation.customerGstin)) && (
                <p style={{ fontSize: '11px', color: '#6B7280', margin: '2px 0 0 0' }}>
                  {quotation.customerPhone ? `Mobile: ${quotation.customerPhone}` : ''}
                  {quotation.customerPhone && quotation.customerEmail ? ' | ' : ''}
                  {quotation.customerEmail ? `Email: ${quotation.customerEmail}` : ''}
                  {quotation.taxMode !== 'none' && quotation.customerGstin
                    ? `${quotation.customerPhone || quotation.customerEmail ? ' | ' : ''}GSTIN: ${quotation.customerGstin}`
                    : ''}
                </p>
              )}
            </div>

            <div style={{ textAlign: 'right' }}>
              {quotation.referenceTitle && (
                <>
                  <span style={{ fontSize: '11px', textTransform: 'uppercase', color: '#9CA3AF', fontWeight: 700 }}>
                    Project / Reference:
                  </span>
                  <p style={{ fontSize: '13px', fontWeight: 700, color: '#064D3D', margin: '2px 0 4px 0' }}>
                    {quotation.referenceTitle}
                  </p>
                </>
              )}
              <span style={{ fontSize: '11px', textTransform: 'uppercase', color: '#9CA3AF', fontWeight: 700 }}>
                Pricing Basis:
              </span>
              <p style={{ fontSize: '12px', fontWeight: 700, color: '#374151', margin: '2px 0 0 0' }}>
                {quotation.taxMode === 'none'
                  ? 'Net Estimate (Without GST)'
                  : quotation.taxMode === 'included'
                  ? 'Prices Inclusive of 18% GST'
                  : '18% GST Extra on Subtotal'}
              </p>
            </div>
          </div>

          {/* Itemized Estimate Table */}
          <table className="print-items-table" style={{ width: '100%', borderCollapse: 'collapse', margin: '18px 0', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: '#F3F4F6', borderBottom: '1.5px solid #D1D5DB' }}>
                <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700, width: '32px' }}>#</th>
                <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700 }}>Item Description</th>
                <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700 }}>SKU / Ref</th>
                <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700, textAlign: 'center' }}>Qty</th>
                <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700, textAlign: 'right' }}>Est. Rate</th>
                <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700, textAlign: 'right' }}>Est. Amount</th>
              </tr>
            </thead>
            <tbody>
              {quotation.items.map((item, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid #E5E7EB' }}>
                  <td style={{ padding: '10px', fontSize: '12px', color: '#6B7280' }}>{idx + 1}</td>
                  <td style={{ padding: '10px', fontSize: '13px', fontWeight: 600 }}>{item.productName}</td>
                  <td style={{ padding: '10px', fontSize: '11px', color: '#6B7280' }}>{item.sku || 'CUSTOM'}</td>
                  <td style={{ padding: '10px', fontSize: '12px', textAlign: 'center' }}>
                    {item.quantity} {item.unit}
                  </td>
                  <td style={{ padding: '10px', fontSize: '12px', textAlign: 'right' }}>
                    ₹{formatCurrency(item.unitPrice)}
                  </td>
                  <td style={{ padding: '10px', fontSize: '13px', fontWeight: 700, textAlign: 'right' }}>
                    ₹{formatCurrency(item.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Summary & Totals */}
          <div className="print-avoid-break" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '20px', marginTop: '14px' }}>
            <div style={{ flex: 1, fontSize: '11.5px', color: '#4B5563' }}>
              {quotation.notes && (
                <div style={{
                  padding: '10px 12px',
                  backgroundColor: '#F9FAFB',
                  border: '1px solid #E5E7EB',
                  borderRadius: '6px',
                }}>
                  <strong style={{ color: '#111827', display: 'block', marginBottom: '2px' }}>Remarks / Notes:</strong>
                  <span style={{ whiteSpace: 'pre-line' }}>{quotation.notes}</span>
                </div>
              )}
            </div>

            <div style={{ width: '300px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#4B5563' }}>
                <span>Estimated Subtotal:</span>
                <span>₹{formatCurrency(quotation.subtotal)}</span>
              </div>
              {quotation.taxAmount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#4B5563' }}>
                  <span>
                    {quotation.taxMode === 'included'
                      ? `GST (${quotation.taxRate}% Included):`
                      : `GST (${quotation.taxRate}% Extra):`}
                  </span>
                  <span>₹{formatCurrency(quotation.taxAmount)}</span>
                </div>
              )}
              {quotation.discountAmount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#DC2626' }}>
                  <span>Special Discount:</span>
                  <span>-₹{formatCurrency(quotation.discountAmount)}</span>
                </div>
              )}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '16px',
                fontWeight: 800,
                color: '#064D3D',
                borderTop: '2px solid #064D3D',
                paddingTop: '8px',
                marginTop: '4px',
              }}>
                <span>Estimated Total:</span>
                <span>₹{formatCurrency(quotation.grandTotal)}</span>
              </div>
            </div>
          </div>

          {/* Terms & Signature */}
          <div className="print-avoid-break" style={{
            marginTop: '34px',
            paddingTop: '14px',
            borderTop: '1px dashed #D1D5DB',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
          }}>
            <div style={{ maxWidth: '430px', fontSize: '10px', color: '#6B7280' }}>
              <p style={{ fontWeight: 700, margin: '0 0 2px 0' }}>Quotation Terms & Conditions:</p>
              <p style={{ margin: 0 }}>1. This is a price estimate / quotation and not a tax invoice.</p>
              <p style={{ margin: 0 }}>2. Quoted prices are valid until {formattedValidUntil} and subject to stock availability.</p>
              <p style={{ margin: 0 }}>3. Delivery & installation schedule to be confirmed upon order confirmation.</p>
            </div>

            <div style={{ textAlign: 'center' }}>
              <div style={{ width: '150px', height: '38px', borderBottom: '1px solid #111827', margin: '0 auto 4px auto' }} />
              <span style={{ fontSize: '11px', fontWeight: 600, color: '#374151', display: 'block' }}>
                For {cleanStoreName}
              </span>
              <span style={{ fontSize: '10px', color: '#6B7280', display: 'block' }}>
                Authorized Signatory
              </span>
            </div>
          </div>
        </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Modal>
  );
};
