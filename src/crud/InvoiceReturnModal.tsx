import React, { useState, useEffect } from 'react';
import { RotateCcw, Plus, Minus, PackageCheck } from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import type { Sale } from '../types';
import { dataService } from '../services/dataService';

interface InvoiceReturnModalProps {
  isOpen: boolean;
  onClose: () => void;
  sale: Sale | null;
  onReturnProcessed: (updatedSale: Sale) => void;
}

export const InvoiceReturnModal: React.FC<InvoiceReturnModalProps> = ({
  isOpen,
  onClose,
  sale,
  onReturnProcessed,
}) => {
  const [returnQtys, setReturnQtys] = useState<Record<number, number>>({});
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && sale) {
      setReturnQtys({});
      setReason('');
      setError('');
    }
  }, [isOpen, sale]);

  if (!sale) return null;

  const setQty = (idx: number, val: number, maxQty: number) => {
    const clamped = Math.max(0, Math.min(maxQty, Math.floor(val) || 0));
    setReturnQtys(prev => ({ ...prev, [idx]: clamped }));
  };

  // Compute live bill deduction preview
  const isNonGst = Boolean(sale.isNonGst);
  const taxRate = isNonGst ? 0 : (sale.taxRate || 18);
  const isIncluded =
    !isNonGst &&
    (sale.taxMode === 'included' ||
      (!sale.taxMode && Math.abs(sale.grandTotal - (sale.subtotal - (sale.discountAmount || 0))) < 0.05));

  let totalUnitsReturning = 0;
  let newSubtotal = 0;
  (sale.items || []).forEach((item, idx) => {
    const rQty = Math.min(item.quantity, returnQtys[idx] || 0);
    totalUnitsReturning += rQty;
    const remQty = Math.max(0, item.quantity - rQty);
    newSubtotal += remQty * item.unitPrice;
  });

  const clampedDiscount = Math.min(sale.discountAmount || 0, newSubtotal);
  let newTax = 0;
  let newGrandTotal = 0;

  if (isNonGst) {
    newGrandTotal = Math.max(0, newSubtotal - clampedDiscount);
  } else if (isIncluded) {
    const netBase = Math.max(0, newSubtotal - clampedDiscount);
    newTax = Math.round(((netBase * taxRate / (100 + taxRate)) + Number.EPSILON) * 100) / 100;
    newGrandTotal = netBase;
  } else {
    newTax = Math.round(((newSubtotal * taxRate / 100) + Number.EPSILON) * 100) / 100;
    newGrandTotal = Math.max(0, newSubtotal + newTax - Math.min(sale.discountAmount || 0, newSubtotal + newTax));
  }

  newGrandTotal = Math.round((newGrandTotal + Number.EPSILON) * 100) / 100;
  const billDeduction = Math.max(0, Math.round(((sale.grandTotal - newGrandTotal) + Number.EPSILON) * 100) / 100);
  const oldPaid = sale.paidAmount !== undefined ? sale.paidAmount : (sale.paymentStatus === 'Pending' ? 0 : sale.grandTotal);
  const newPaid = Math.min(oldPaid, newGrandTotal);
  const refundDue = Math.max(0, Math.round(((oldPaid - newGrandTotal) + Number.EPSILON) * 100) / 100);
  const newPending = Math.max(0, Math.round(((newGrandTotal - newPaid) + Number.EPSILON) * 100) / 100);

  const handleConfirmReturn = async () => {
    const entries = Object.entries(returnQtys)
      .map(([idxStr, qty]) => ({ itemIndex: Number(idxStr), returnQty: qty }))
      .filter(e => e.returnQty > 0);

    if (entries.length === 0) {
      setError('Select quantity for at least one product to mark as returned.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const updated = await dataService.returnSaleItems(sale.id, entries, reason.trim() || undefined);
      onReturnProcessed(updated);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to process product return');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Return Products • ${sale.invoiceNumber}`}
      subtitle={`Client: ${sale.customerName} • Adds returned qty back to stock & deducts from bill`}
      maxWidth="720px"
      footer={
        <>
          <Button variant="outlined" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button
            variant="danger"
            icon={<RotateCcw size={15} />}
            onClick={() => void handleConfirmReturn()}
            isLoading={loading}
            disabled={totalUnitsReturning === 0}
            type="button"
          >
            {totalUnitsReturning > 0
              ? `Mark Returned & Add Stock (-₹${billDeduction.toLocaleString('en-IN')})`
              : 'Confirm Return'}
          </Button>
        </>
      }
    >
      {error && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--color-danger-bg)',
            color: 'var(--color-danger)',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ overflowX: 'auto', border: '1px solid var(--color-neutral-300)', borderRadius: '10px' }}>
          <table style={{ width: '100%', minWidth: '540px', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ backgroundColor: '#F1F5F9', borderBottom: '1.5px solid #CBD5E1' }}>
                <th style={{ padding: '9px 12px', textAlign: 'left' }}>Product</th>
                <th style={{ padding: '9px 10px', textAlign: 'center' }}>Billed</th>
                <th style={{ padding: '9px 10px', textAlign: 'right' }}>Rate</th>
                <th style={{ padding: '9px 10px', textAlign: 'center' }}>Return Qty</th>
                <th style={{ padding: '9px 12px', textAlign: 'right' }}>Quick</th>
              </tr>
            </thead>
            <tbody>
              {(sale.items || []).map((item, idx) => {
                const returnedSoFar = item.returnedQuantity || 0;
                const rQty = returnQtys[idx] || 0;
                const fullyReturned = item.quantity <= 0;

                return (
                  <tr
                    key={idx}
                    style={{
                      borderBottom: '1px solid #E2E8F0',
                      backgroundColor: fullyReturned ? '#FEF2F2' : rQty > 0 ? '#FFFBEB' : '#FFFFFF',
                    }}
                  >
                    <td style={{ padding: '9px 12px' }}>
                      <div style={{
                        fontWeight: 700,
                        textDecoration: fullyReturned ? 'line-through' : 'none',
                        color: fullyReturned ? '#991B1B' : '#0F172A',
                      }}>
                        {item.productName}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '11px', color: '#64748B' }}>{item.sku}</span>
                        {returnedSoFar > 0 && (
                          <Badge variant="danger" size="sm">
                            Returned: {returnedSoFar} {item.unit}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '9px 10px', textAlign: 'center', fontWeight: 700 }}>
                      {item.quantity} {item.unit}
                    </td>
                    <td style={{ padding: '9px 10px', textAlign: 'right', fontWeight: 600 }}>
                      ₹{item.unitPrice.toLocaleString('en-IN')}
                    </td>
                    <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                      {fullyReturned ? (
                        <Badge variant="danger" size="sm">Already Returned</Badge>
                      ) : (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <button
                            type="button"
                            onClick={() => setQty(idx, rQty - 1, item.quantity)}
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '6px',
                              border: '1px solid #CBD5E1',
                              backgroundColor: '#FFFFFF',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Minus size={12} />
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={item.quantity}
                            value={rQty}
                            onChange={(e) => setQty(idx, Number(e.target.value), item.quantity)}
                            style={{
                              width: '52px',
                              padding: '4px 6px',
                              textAlign: 'center',
                              borderRadius: '6px',
                              border: '1.5px solid #CBD5E1',
                              fontWeight: 800,
                              fontSize: '12.5px',
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => setQty(idx, rQty + 1, item.quantity)}
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '6px',
                              border: '1px solid #CBD5E1',
                              backgroundColor: '#FFFFFF',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '9px 12px', textAlign: 'right' }}>
                      {!fullyReturned && (
                        <button
                          type="button"
                          onClick={() => setQty(idx, rQty === item.quantity ? 0 : item.quantity, item.quantity)}
                          style={{
                            padding: '4px 9px',
                            borderRadius: '6px',
                            border: '1px solid #FCA5A5',
                            backgroundColor: rQty === item.quantity ? '#DC2626' : '#FEF2F2',
                            color: rQty === item.quantity ? '#FFFFFF' : '#B91C1C',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {rQty === item.quantity ? 'Clear' : 'Return All'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <Input
          label="Return Reason / Note (Optional)"
          placeholder="e.g. Excess material returned by customer / wrong wattage"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />

        {/* Summary Preview */}
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: totalUnitsReturning > 0 ? '#ECFDF5' : '#F8FAFC',
            border: `1.5px solid ${totalUnitsReturning > 0 ? '#6EE7B7' : '#CBD5E1'}`,
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            fontSize: '12.5px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 800, color: '#065F46' }}>
            <PackageCheck size={16} />
            <span>Return Summary ({totalUnitsReturning} unit(s) added back to inventory)</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
            <span>Current Bill Total:</span>
            <strong>₹{sale.grandTotal.toLocaleString('en-IN')}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#DC2626', fontWeight: 700 }}>
            <span>Minus Returned Value:</span>
            <span>-₹{billDeduction.toLocaleString('en-IN')}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #CBD5E1', paddingTop: '6px', fontSize: '14px', fontWeight: 900, color: '#064D3D' }}>
            <span>Updated Net Bill Total:</span>
            <span>₹{newGrandTotal.toLocaleString('en-IN')}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#334155' }}>
            <span>New Pending Balance:</span>
            <strong>₹{newPending.toLocaleString('en-IN')}</strong>
          </div>
          {refundDue > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#0369A1', fontWeight: 800 }}>
              <span>Refund / Credit Adjusting Against Paid Amount:</span>
              <span>₹{refundDue.toLocaleString('en-IN')}</span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
