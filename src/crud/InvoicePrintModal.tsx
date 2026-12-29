import React, { useState, useEffect } from 'react';
import { Printer, FileText, Receipt as ReceiptIcon, MessageCircle, RotateCcw } from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import type { Sale, Customer } from '../types';
import { dataService } from '../services/dataService';
import { buildInvoiceWhatsAppMessage, openWhatsAppChat } from '../utils/whatsapp';
import { InvoiceReturnModal } from './InvoiceReturnModal';

interface InvoicePrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  sale: Sale | null;
  customer?: Customer | null;
  customers?: Customer[];
  onReturnProcessed?: (updatedSale: Sale) => void;
}

export const InvoicePrintModal: React.FC<InvoicePrintModalProps> = ({
  isOpen,
  onClose,
  sale,
  customer,
  customers,
  onReturnProcessed,
}) => {
  const [printFormat, setPrintFormat] = useState<'A4' | 'Thermal'>('A4');
  const [customerDetails, setCustomerDetails] = useState<Customer | null>(customer || null);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [returnedOverride, setReturnedOverride] = useState<Sale | null>(null);

  useEffect(() => {
    if (customer) {
      setCustomerDetails(customer);
      return;
    }
    if (sale?.customerId) {
      if (customers && customers.length > 0) {
        const found = customers.find(c => c.id === sale.customerId);
        if (found) {
          setCustomerDetails(found);
          return;
        }
      }
      dataService.getCustomers().then(list => {
        const found = list.find(c => c.id === sale.customerId);
        if (found) setCustomerDetails(found);
      }).catch(() => {});
    } else {
      setCustomerDetails(null);
    }
  }, [sale, customer, customers]);

  const activeSale = returnedOverride && returnedOverride.id === sale?.id ? returnedOverride : sale;

  if (!activeSale) return null;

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
    } catch (e) {
      // ignore
    }
    return {
      name: 'GARHWAL LIGHTS',
      tagline: 'Architectural & Decorative Lighting Showroom',
      address: 'Shivam Heights, Ramlila Maidan, Tilak Nagar, Sikar, Rajasthan 332001',
      gstin: '05AAACG1234F1Z8',
      phone: '+91 98970 12345',
    };
  })();

  const cleanStoreName = (storeProfile.name || 'Garhwal Lights')
    .replace(/\s*-\s*Retail\s*&\s*Showroom/gi, '')
    .replace(/\s*-\s*Retail\s*Showroom/gi, '')
    .replace(/\s*Retail\s*&\s*Showroom/gi, '')
    .replace(/\s*Retail\s*Showroom/gi, '')
    .trim() || 'Garhwal Lights';

  const handlePrint = () => {
    document.body.classList.add('printing-modal');
    const cleanup = () => {
      document.body.classList.remove('printing-modal');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1000);
  };

  const handleSendWhatsApp = async () => {
    const phone = customerDetails?.phone || activeSale.customerPhone;
    const msg = buildInvoiceWhatsAppMessage(activeSale);
    await openWhatsAppChat(phone, msg);
  };

  const hasReturnableItems = activeSale.items.some(i => i.quantity > 0);
  const hasReturnedItems = activeSale.items.some(i => (i.returnedQuantity || 0) > 0) || (activeSale.returnedAmount || 0) > 0;

  const formattedDate = new Date(activeSale.createdAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const formatCurrency = (amount: number) => {
    // Avoid ugly floating-point math like 30878.239999999998
    const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
    return rounded % 1 === 0
      ? rounded.toLocaleString('en-IN')
      : rounded.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Invoice & Receipt Preview"
      subtitle={`Invoice #${activeSale.invoiceNumber} • ${activeSale.customerName}${hasReturnedItems ? ' • Has Returned Items' : ''}`}
      maxWidth={printFormat === 'A4' ? '820px' : '540px'}
      footer={
        <div style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}>
          <Button variant="outlined" size="md" onClick={onClose} type="button">
            Close
          </Button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {hasReturnableItems && (
              <Button
                variant="danger"
                size="md"
                icon={<RotateCcw size={15} />}
                onClick={() => setIsReturnModalOpen(true)}
                type="button"
              >
                Return Items
              </Button>
            )}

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
              icon={<Printer size={16} />}
              onClick={handlePrint}
              type="button"
              style={{ minWidth: '150px' }}
            >
              {printFormat === 'A4' ? 'Print A4 Invoice' : 'Print Thermal Slip'}
            </Button>
          </div>
        </div>
      }
    >
      {/* Format Selector Pill Tabs (Screen Only - Hidden in Print) */}
      <div className="no-print" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: '16px',
      }}>
        <div style={{
          display: 'inline-flex',
          padding: '4px',
          backgroundColor: 'var(--color-neutral-250)',
          borderRadius: 'var(--radius-full)',
          border: '1px solid var(--color-neutral-300)',
          gap: '6px',
        }}>
          <button
            type="button"
            onClick={() => setPrintFormat('A4')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 18px',
              borderRadius: 'var(--radius-full)',
              border: 'none',
              backgroundColor: printFormat === 'A4' ? 'var(--color-primary-800)' : 'transparent',
              color: printFormat === 'A4' ? '#FFFFFF' : 'var(--color-neutral-700)',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <FileText size={15} color={printFormat === 'A4' ? '#FFFFFF' : 'currentColor'} />
            A4 Tax Invoice
          </button>

          <button
            type="button"
            onClick={() => setPrintFormat('Thermal')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 18px',
              borderRadius: 'var(--radius-full)',
              border: 'none',
              backgroundColor: printFormat === 'Thermal' ? 'var(--color-primary-800)' : 'transparent',
              color: printFormat === 'Thermal' ? '#FFFFFF' : 'var(--color-neutral-700)',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <ReceiptIcon size={15} color={printFormat === 'Thermal' ? '#FFFFFF' : 'currentColor'} />
            80mm Thermal Slip
          </button>
        </div>
      </div>

      {/* Printable Paper Area */}
      <div className="printable-area" style={{ color: '#111827', fontSize: '13px', lineHeight: '1.4' }}>
        {printFormat === 'A4' ? (
          /* A4 Standard Tax Invoice Format (supports multi-page printing with repeating headers & page margins) */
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
            {/* Header / Store details */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderBottom: '2px solid #064D3D', paddingBottom: '16px' }}>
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
                  {!activeSale.isNonGst ? `GSTIN: ${storeProfile.gstin || '05AAACG1234F1Z8'} | ` : ''}Phone: {storeProfile.phone || '+91 98970 12345'}
                </p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{
                  display: 'inline-block',
                  backgroundColor: activeSale.isNonGst ? '#334155' : '#064D3D',
                  color: '#FFFFFF',
                  padding: '4px 12px',
                  borderRadius: '4px',
                  fontSize: '12px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}>
                  {activeSale.isNonGst ? 'Retail Bill' : 'Tax Invoice'}
                </span>
                <p style={{ fontSize: '13px', fontWeight: 700, margin: '8px 0 2px 0' }}>
                  {activeSale.invoiceNumber}
                </p>
                <p style={{ fontSize: '11px', color: '#6B7280', margin: 0 }}>
                  Date: {formattedDate}
                </p>
              </div>
            </div>

            {/* Bill To */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '16px 0',
              borderBottom: '1px solid #E5E7EB',
            }}>
              <div>
                <span style={{ fontSize: '11px', textTransform: 'uppercase', color: '#9CA3AF', fontWeight: 700 }}>
                  Billed To:
                </span>
                <p style={{ fontSize: '14px', fontWeight: 700, margin: '2px 0 0 0', color: '#111827' }}>
                  {activeSale.customerName}
                </p>
                {/* Only include address, GSTIN, and mobile below customer name if selected from our list */}
                {activeSale.customerId ? (
                  <>
                    {(activeSale.customerAddress || customerDetails?.address) && (
                      <p style={{ fontSize: '11px', color: '#6B7280', margin: '2px 0 0 0' }}>
                        {activeSale.customerAddress || customerDetails?.address}
                      </p>
                    )}
                    {((!activeSale.isNonGst && (activeSale.customerGstin || customerDetails?.gstin)) || (activeSale.customerPhone || customerDetails?.phone)) && (
                      <p style={{ fontSize: '11px', color: '#6B7280', margin: '2px 0 0 0' }}>
                        {!activeSale.isNonGst && (activeSale.customerGstin || customerDetails?.gstin) ? `GSTIN: ${activeSale.customerGstin || customerDetails?.gstin}` : ''}
                        {(!activeSale.isNonGst && (activeSale.customerGstin || customerDetails?.gstin) && (activeSale.customerPhone || customerDetails?.phone)) ? ' | ' : ''}
                        {(activeSale.customerPhone || customerDetails?.phone) ? `Mobile: ${activeSale.customerPhone || customerDetails?.phone}` : ''}
                      </p>
                    )}
                  </>
                ) : (
                  activeSale.customerPhone && (
                    <p style={{ fontSize: '12px', color: '#4B5563', margin: '2px 0 0 0' }}>
                      Phone: {activeSale.customerPhone}
                    </p>
                  )
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '11px', textTransform: 'uppercase', color: '#9CA3AF', fontWeight: 700 }}>
                  Payment Details:
                </span>
                <p style={{ fontSize: '12px', fontWeight: 600, color: '#111827', margin: '2px 0 0 0' }}>
                  Mode: <strong style={{ color: '#064D3D' }}>{activeSale.paymentMethod}</strong>
                </p>
                {activeSale.paymentMethod === 'Split (Cash + UPI)' && (
                  <p style={{ fontSize: '11px', color: '#4B5563', margin: '1px 0 0 0' }}>
                    Cash: <strong>₹{formatCurrency(activeSale.cashAmount || 0)}</strong> • UPI: <strong>₹{formatCurrency(activeSale.upiAmount || 0)}</strong>
                  </p>
                )}
                <p style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: activeSale.paymentStatus === 'Paid' ? '#16A34A' : activeSale.paymentStatus === 'Partial' ? '#D97706' : '#DC2626',
                  margin: '2px 0 0 0',
                }}>
                  Status: <strong>{activeSale.paymentStatus === 'Paid' ? 'Paid (Full)' : activeSale.paymentStatus === 'Partial' ? 'Partial Payment' : 'Pending Payment'}</strong>
                </p>
              </div>
            </div>

            {/* Itemized Table */}
            <table className="print-items-table" style={{ width: '100%', borderCollapse: 'collapse', margin: '20px 0', textAlign: 'left' }}>
              <thead>
                <tr style={{ backgroundColor: '#F3F4F6', borderBottom: '1.5px solid #D1D5DB' }}>
                  <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700, width: '30px' }}>#</th>
                  <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700 }}>Item Description</th>
                  <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700 }}>SKU</th>
                  <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700, textAlign: 'center' }}>Qty</th>
                  <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700, textAlign: 'right' }}>Unit Rate</th>
                  <th style={{ padding: '8px 10px', fontSize: '11px', fontWeight: 700, textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {activeSale.items.map((item, index) => {
                  const fullReturned = Boolean(item.isReturned) || (item.quantity <= 0 && (item.returnedQuantity || 0) > 0);
                  const partialReturned = !fullReturned && (item.returnedQuantity || 0) > 0;
                  return (
                    <tr key={index} style={{ borderBottom: '1px solid #E5E7EB', backgroundColor: fullReturned ? '#FEF2F2' : undefined }}>
                      <td style={{ padding: '10px', fontSize: '12px', color: '#6B7280' }}>{index + 1}</td>
                      <td style={{ padding: '10px', fontSize: '13px', fontWeight: 600 }}>
                        <span style={{ textDecoration: fullReturned ? 'line-through' : 'none', color: fullReturned ? '#991B1B' : '#111827' }}>
                          {item.productName}
                        </span>
                        {fullReturned && (
                          <span style={{
                            marginLeft: '8px',
                            padding: '2px 7px',
                            borderRadius: '4px',
                            backgroundColor: '#FEE2E2',
                            color: '#B91C1C',
                            fontSize: '10px',
                            fontWeight: 800,
                            border: '1px solid #FCA5A5',
                          }}>
                            RETURNED ({item.returnedQuantity || 0} {item.unit})
                          </span>
                        )}
                        {partialReturned && (
                          <span style={{
                            marginLeft: '8px',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            backgroundColor: '#FFFBEB',
                            color: '#B45309',
                            fontSize: '10px',
                            fontWeight: 700,
                            border: '1px solid #FCD34D',
                          }}>
                            Returned: {item.returnedQuantity} {item.unit}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '10px', fontSize: '11px', color: '#6B7280' }}>{item.sku}</td>
                      <td style={{ padding: '10px', fontSize: '12px', textAlign: 'center' }}>
                        {fullReturned ? `0 ${item.unit}` : `${item.quantity} ${item.unit}`}
                      </td>
                      <td style={{ padding: '10px', fontSize: '12px', textAlign: 'right' }}>₹{formatCurrency(item.unitPrice)}</td>
                      <td style={{ padding: '10px', fontSize: '13px', fontWeight: 700, textAlign: 'right' }}>₹{formatCurrency(item.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Calculations & Summary */}
            <div className="print-avoid-break" style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
              <div style={{ width: '310px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#4B5563' }}>
                  <span>Subtotal:</span>
                  <span>₹{formatCurrency(activeSale.subtotal)}</span>
                </div>
                {(activeSale.returnedAmount || 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#B91C1C', fontWeight: 700 }}>
                    <span>Returned Items Deducted:</span>
                    <span>-₹{formatCurrency(activeSale.returnedAmount || 0)}</span>
                  </div>
                )}
                {activeSale.taxAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#4B5563' }}>
                    <span>
                      {activeSale.taxMode === 'included' || (!activeSale.taxMode && Math.abs(activeSale.grandTotal - (activeSale.subtotal - (activeSale.discountAmount || 0))) < 0.05)
                        ? 'GST Already Paid (18% Included):'
                        : `GST (${activeSale.taxRate}% Added):`}
                    </span>
                    <span>₹{formatCurrency(activeSale.taxAmount)}</span>
                  </div>
                )}
                {activeSale.discountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#DC2626' }}>
                    <span>Discount:</span>
                    <span>-₹{formatCurrency(activeSale.discountAmount)}</span>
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
                  <span>Grand Total:</span>
                  <span>₹{formatCurrency(activeSale.grandTotal)}</span>
                </div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '13px',
                  fontWeight: 700,
                  color: '#16A34A',
                  marginTop: '2px',
                }}>
                  <span>Amount Paid:</span>
                  <span>₹{formatCurrency(activeSale.paidAmount !== undefined ? activeSale.paidAmount : (activeSale.paymentStatus === 'Pending' ? 0 : activeSale.grandTotal))}</span>
                </div>

                {(activeSale.pendingAmount !== undefined ? activeSale.pendingAmount > 0 : (activeSale.grandTotal - (activeSale.paidAmount || 0) > 0 && activeSale.paymentStatus !== 'Paid')) && (
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '14px',
                    fontWeight: 800,
                    color: '#DC2626',
                    backgroundColor: '#FEF2F2',
                    padding: '6px 10px',
                    borderRadius: '4px',
                    border: '1px solid #FCA5A5',
                    marginTop: '4px',
                  }}>
                    <span>Pending Balance:</span>
                    <span>₹{formatCurrency(activeSale.pendingAmount !== undefined ? activeSale.pendingAmount : Math.max(0, activeSale.grandTotal - (activeSale.paidAmount || 0)))}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Terms & Footer */}
            <div className="print-avoid-break" style={{ marginTop: '36px', paddingTop: '16px', borderTop: '1px dashed #D1D5DB', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <div style={{ maxWidth: '400px', fontSize: '10px', color: '#6B7280' }}>
                <p style={{ fontWeight: 700, margin: '0 0 2px 0' }}>Terms & Conditions:</p>
                <p style={{ margin: 0 }}>1. Goods once sold can be returned or exchanged within 2 months in original condition.</p>
                <p style={{ margin: 0 }}>2. 1-2 Year Manufacturer Warranty on LED drivers, downlights & strip lights.</p>
                <p style={{ margin: 0 }}>3. Subject to Sikar Jurisdiction.</p>
              </div>

              <div style={{ textAlign: 'center' }}>
                <div style={{ width: '150px', height: '40px', borderBottom: '1px solid #111827', margin: '0 auto 4px auto' }} />
                <span style={{ fontSize: '11px', fontWeight: 600, color: '#374151', display: 'block' }}>For {cleanStoreName}</span>
                <span style={{ fontSize: '10px', color: '#6B7280', display: 'block' }}>Retail Showroom</span>
              </div>
            </div>
          </div>
                </td>
              </tr>
            </tbody>
          </table>
        ) : (
          /* 80mm Thermal Receipt Format */
          <div style={{
            maxWidth: '340px',
            margin: '0 auto',
            padding: '20px',
            border: '1px dashed #9CA3AF',
            fontFamily: 'monospace',
            fontSize: '12px',
            backgroundColor: '#FAFAFA',
            boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
          }}>
            <div style={{ textAlign: 'center', marginBottom: '12px' }}>
              <h2 style={{ fontSize: '17px', fontWeight: 900, margin: 0, color: '#000' }}>{storeProfile.name ? storeProfile.name.toUpperCase() : 'GARHWAL LIGHTS'}</h2>
              <p style={{ margin: '2px 0', fontSize: '11px', color: '#374151' }}>Showroom - Sikar, Rajasthan</p>
              <p style={{ margin: '2px 0', fontSize: '10px', color: '#4B5563' }}>Ph: {storeProfile.phone || '+91 98970 12345'}</p>
              <p style={{ margin: '6px 0 0 0', borderTop: '1px dashed #000', paddingTop: '6px', fontWeight: 700 }}>
                {activeSale.isNonGst ? 'Bill' : 'Inv'}: {activeSale.invoiceNumber}
              </p>
              <p style={{ margin: 0, fontSize: '10px', color: '#6B7280' }}>{formattedDate}</p>
              <p style={{ margin: '4px 0 0 0', fontSize: '11px', fontWeight: 700 }}>Cust: {activeSale.customerName}</p>
              {activeSale.customerId ? (
                <>
                  {(activeSale.customerAddress || customerDetails?.address) && (
                    <p style={{ margin: '1px 0 0 0', fontSize: '10px', color: '#4B5563' }}>{activeSale.customerAddress || customerDetails?.address}</p>
                  )}
                  {((!activeSale.isNonGst && (activeSale.customerGstin || customerDetails?.gstin)) || (activeSale.customerPhone || customerDetails?.phone)) && (
                    <p style={{ margin: '1px 0 0 0', fontSize: '10px', color: '#4B5563' }}>
                      {!activeSale.isNonGst && (activeSale.customerGstin || customerDetails?.gstin) ? `GSTIN: ${activeSale.customerGstin || customerDetails?.gstin}` : ''}
                      {(!activeSale.isNonGst && (activeSale.customerGstin || customerDetails?.gstin) && (activeSale.customerPhone || customerDetails?.phone)) ? ' | ' : ''}
                      {(activeSale.customerPhone || customerDetails?.phone) ? `Mob: ${activeSale.customerPhone || customerDetails?.phone}` : ''}
                    </p>
                  )}
                </>
              ) : (
                activeSale.customerPhone && <p style={{ margin: '1px 0 0 0', fontSize: '10px', color: '#4B5563' }}>Phone: {activeSale.customerPhone}</p>
              )}
            </div>

            <div style={{ borderTop: '1px dashed #000', borderBottom: '1px dashed #000', padding: '8px 0', margin: '8px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, paddingBottom: '4px' }}>
                <span>Item</span>
                <span>Qty x Rate</span>
                <span>Total</span>
              </div>
              {activeSale.items.map((i, idx) => {
                const fullReturned = Boolean(i.isReturned) || (i.quantity <= 0 && (i.returnedQuantity || 0) > 0);
                return (
                  <div key={idx} style={{ marginTop: '6px' }}>
                    <div style={{ fontWeight: 700, textDecoration: fullReturned ? 'line-through' : 'none' }}>
                      {i.productName} {fullReturned ? '[RETURNED]' : (i.returnedQuantity || 0) > 0 ? `(Ret: ${i.returnedQuantity})` : ''}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4B5563', fontSize: '11px', marginTop: '1px' }}>
                      <span>{fullReturned ? `0 (Ret ${i.returnedQuantity}) ${i.unit}` : `${i.quantity} ${i.unit}`} @ ₹{formatCurrency(i.unitPrice)}</span>
                      <span style={{ fontWeight: 700, color: '#000' }}>₹{formatCurrency(i.total)}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div>Subtotal: ₹{formatCurrency(activeSale.subtotal)}</div>
              {(activeSale.returnedAmount || 0) > 0 && (
                <div style={{ color: '#B91C1C', fontWeight: 700 }}>Returned Deducted: -₹{formatCurrency(activeSale.returnedAmount || 0)}</div>
              )}
              {activeSale.taxAmount > 0 && (
                <div>
                  {activeSale.taxMode === 'included' || (!activeSale.taxMode && Math.abs(activeSale.grandTotal - (activeSale.subtotal - (activeSale.discountAmount || 0))) < 0.05)
                    ? `GST Already Paid (18%): ₹${formatCurrency(activeSale.taxAmount)}`
                    : `GST (${activeSale.taxRate}%): ₹${formatCurrency(activeSale.taxAmount)}`}
                </div>
              )}
              {activeSale.discountAmount > 0 && <div style={{ color: '#DC2626' }}>Discount: -₹{formatCurrency(activeSale.discountAmount)}</div>}
              <div style={{
                fontSize: '15px',
                fontWeight: 900,
                borderTop: '1.5px solid #000',
                paddingTop: '6px',
                marginTop: '4px',
                color: '#000',
              }}>
                TOTAL: ₹{formatCurrency(activeSale.grandTotal)}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, color: '#16A34A', marginTop: '2px' }}>
                <span>Paid:</span>
                <span>₹{formatCurrency(activeSale.paidAmount !== undefined ? activeSale.paidAmount : (activeSale.paymentStatus === 'Pending' ? 0 : activeSale.grandTotal))}</span>
              </div>
              {(activeSale.pendingAmount !== undefined ? activeSale.pendingAmount > 0 : (activeSale.grandTotal - (activeSale.paidAmount || 0) > 0 && activeSale.paymentStatus !== 'Paid')) && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 900, color: '#DC2626', borderTop: '1px dashed #DC2626', paddingTop: '3px' }}>
                  <span>PENDING BAL:</span>
                  <span>₹{formatCurrency(activeSale.pendingAmount !== undefined ? activeSale.pendingAmount : Math.max(0, activeSale.grandTotal - (activeSale.paidAmount || 0)))}</span>
                </div>
              )}
              <div style={{ fontSize: '11px', color: '#4B5563', marginTop: '3px' }}>
                Paid via: <strong>{activeSale.paymentMethod}</strong>
                {activeSale.paymentMethod === 'Split (Cash + UPI)' && (
                  <div>(Cash: ₹{formatCurrency(activeSale.cashAmount || 0)} | UPI: ₹{formatCurrency(activeSale.upiAmount || 0)})</div>
                )}
              </div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: activeSale.paymentStatus === 'Paid' ? '#16A34A' : activeSale.paymentStatus === 'Partial' ? '#D97706' : '#DC2626' }}>
                Status: {activeSale.paymentStatus}
              </div>
            </div>

            <div style={{ textAlign: 'center', marginTop: '18px', fontSize: '11px', borderTop: '1px dashed #D1D5DB', paddingTop: '10px' }}>
              <p style={{ margin: 0, fontWeight: 700 }}>Thank you for lighting your home with us!</p>
              <p style={{ margin: '2px 0 0 0', color: '#6B7280' }}>Return & Exchange Valid for 2 Months</p>
              <p style={{ margin: '2px 0 0 0', color: '#9CA3AF', fontSize: '10px' }}>Please Visit Again</p>
            </div>
          </div>
        )}
      </div>
      <InvoiceReturnModal
        isOpen={isReturnModalOpen}
        onClose={() => setIsReturnModalOpen(false)}
        sale={activeSale}
        onReturnProcessed={(updated) => {
          setReturnedOverride(updated);
          onReturnProcessed?.(updated);
        }}
      />
    </Modal>
  );
};
