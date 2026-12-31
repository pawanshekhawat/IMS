import React, { useState, useEffect } from 'react';
import { Plus, Trash2, ReceiptText } from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import type { Supplier, Product, Purchase, PurchaseItem } from '../types';
import { dataService } from '../services/dataService';
import { getStoreGstProfile, isValidGstin, round2, INDIAN_STATE_CODES } from '../utils/gstEngine';
import { PriceLotsBadge } from '../components/common/PriceLotsBadge';

interface PurchaseCrudModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  suppliers: Supplier[];
  products: Product[];
  purchaseToEdit?: Purchase | null;
}

const GST_RATES = [5, 12, 18, 28];

export const PurchaseCrudModal: React.FC<PurchaseCrudModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  suppliers,
  products,
  purchaseToEdit = null,
}) => {
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [supplierGstin, setSupplierGstin] = useState('');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [supplierInvoiceDate, setSupplierInvoiceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [taxMode, setTaxMode] = useState<'included' | 'added' | 'none'>('included');
  const [taxRate, setTaxRate] = useState<number>(18);
  const [itcEligible, setItcEligible] = useState<boolean>(true);
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Local draft item state
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id || '');
  const [itemQuantity, setItemQuantity] = useState(10);
  const [itemCostPrice, setItemCostPrice] = useState(products[0]?.costPrice || 0);
  const [itemSellingPrice, setItemSellingPrice] = useState(products[0]?.sellingPrice || 0);

  // Sync state when modal opens
  useEffect(() => {
    if (!isOpen) return;

    if (purchaseToEdit) {
      setSupplierId(purchaseToEdit.supplierId || suppliers[0]?.id || '');
      const linkedSup = suppliers.find(s => s.id === purchaseToEdit.supplierId);
      setSupplierGstin(purchaseToEdit.supplierGstin || linkedSup?.gstin || '');
      setSupplierInvoiceNo(purchaseToEdit.supplierInvoiceNo || '');
      const rawDate = purchaseToEdit.supplierInvoiceDate || purchaseToEdit.orderDate || purchaseToEdit.createdAt;
      setSupplierInvoiceDate(rawDate ? rawDate.split('T')[0] : new Date().toISOString().split('T')[0]);
      setTaxMode(purchaseToEdit.taxMode || (linkedSup?.gstin ? 'included' : 'included'));
      setTaxRate(purchaseToEdit.taxRate !== undefined ? purchaseToEdit.taxRate : 18);
      setItcEligible(purchaseToEdit.itcEligible !== undefined ? purchaseToEdit.itcEligible : true);
      setItems(purchaseToEdit.items || []);
      setNotes(purchaseToEdit.notes || '');
    } else {
      const defSup = suppliers.find(s => s.id === supplierId) || suppliers[0];
      if (defSup) {
        setSupplierId(defSup.id);
        setSupplierGstin(defSup.gstin || '');
      }
      setSupplierInvoiceNo('');
      setSupplierInvoiceDate(new Date().toISOString().split('T')[0]);
      setTaxMode('included');
      setTaxRate(18);
      setItcEligible(true);
      setItems([]);
      setNotes('');
    }

    if (products.length > 0 && (!selectedProductId || !products.some(p => p.id === selectedProductId))) {
      setSelectedProductId(products[0].id);
      setItemCostPrice(products[0].costPrice || 0);
      setItemSellingPrice(products[0].sellingPrice || 0);
    }
    setError('');
  }, [isOpen, purchaseToEdit]);

  const handleSupplierChange = (newSupId: string) => {
    setSupplierId(newSupId);
    const sup = suppliers.find(s => s.id === newSupId);
    setSupplierGstin(sup?.gstin || '');
  };

  const handleProductChange = (prodId: string) => {
    setSelectedProductId(prodId);
    const prod = products.find(p => p.id === prodId);
    if (prod) {
      setItemCostPrice(prod.costPrice);
      setItemSellingPrice(prod.sellingPrice);
    }
  };

  const handleAddItem = () => {
    const targetProdId = selectedProductId || products[0]?.id;
    const prod = products.find(p => p.id === targetProdId);
    if (!prod) {
      setError('Please select a product item from the catalog');
      return;
    }
    if (!itemQuantity || itemQuantity <= 0) {
      setError('Item order quantity must be greater than 0');
      return;
    }

    const price = itemCostPrice !== undefined && itemCostPrice >= 0 ? itemCostPrice : (prod.costPrice || 0);
    const sellPrice = itemSellingPrice !== undefined && itemSellingPrice >= 0 ? itemSellingPrice : (prod.sellingPrice || 0);
    const existingIndex = items.findIndex(
      i =>
        i.productId === prod.id &&
        Math.abs(i.costPrice - price) < 0.01 &&
        Math.abs((i.sellingPrice ?? prod.sellingPrice) - sellPrice) < 0.01
    );
    if (existingIndex > -1) {
      const updated = [...items];
      updated[existingIndex].quantity += itemQuantity;
      updated[existingIndex].costPrice = price;
      updated[existingIndex].sellingPrice = sellPrice;
      updated[existingIndex].total = round2(updated[existingIndex].quantity * price);
      setItems(updated);
    } else {
      setItems([
        ...items,
        {
          productId: prod.id,
          productName: prod.name,
          costPrice: price,
          sellingPrice: sellPrice,
          quantity: itemQuantity,
          unit: prod.unit || 'pcs',
          total: round2(price * itemQuantity),
        },
      ]);
    }
    setError('');
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const itemsSubtotal = round2(items.reduce((sum, item) => sum + item.total, 0));
  const effectiveRate = taxMode === 'none' ? 0 : taxRate;

  let taxableValue = itemsSubtotal;
  let taxAmount = 0;
  let totalAmount = itemsSubtotal;

  if (taxMode === 'included' && effectiveRate > 0) {
    taxAmount = round2((itemsSubtotal * effectiveRate) / (100 + effectiveRate));
    taxableValue = round2(Math.max(0, itemsSubtotal - taxAmount));
    totalAmount = itemsSubtotal;
  } else if (taxMode === 'added' && effectiveRate > 0) {
    taxableValue = itemsSubtotal;
    taxAmount = round2((itemsSubtotal * effectiveRate) / 100);
    totalAmount = round2(itemsSubtotal + taxAmount);
  }

  const storeProfile = getStoreGstProfile();
  const cleanGstin = supplierGstin.trim().toUpperCase();
  const validGstin = isValidGstin(cleanGstin);
  const posCode = validGstin ? cleanGstin.slice(0, 2) : storeProfile.homeStateCode;
  const isInterState = posCode !== storeProfile.homeStateCode;
  const igstAmt = isInterState ? taxAmount : 0;
  const cgstAmt = isInterState ? 0 : round2(taxAmount / 2);
  const sgstAmt = isInterState ? 0 : round2(taxAmount - cgstAmt);

  const handleSubmit = async () => {
    if (items.length === 0) {
      setError('Please add at least one product item to the order');
      return;
    }
    const targetSupplierId = supplierId || suppliers[0]?.id;
    const sup = suppliers.find(s => s.id === targetSupplierId);
    if (!sup) {
      setError('Please select a supplier');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const payload = {
        supplierId: sup.id,
        supplierName: sup.name,
        supplierGstin: cleanGstin || undefined,
        supplierInvoiceNo: supplierInvoiceNo.trim() || undefined,
        supplierInvoiceDate: supplierInvoiceDate || new Date().toISOString().split('T')[0],
        items,
        subtotal: taxableValue,
        taxMode,
        taxRate: effectiveRate,
        taxAmount,
        itcEligible: taxMode !== 'none' && itcEligible,
        totalAmount,
        orderDate: supplierInvoiceDate || purchaseToEdit?.orderDate || new Date().toISOString().split('T')[0],
        notes,
      };

      if (purchaseToEdit) {
        await dataService.updatePurchase(purchaseToEdit.id, payload);
      } else {
        await dataService.createPurchase({
          ...payload,
          paymentStatus: 'Pending',
        });
      }

      setItems([]);
      setNotes('');
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save purchase order');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={purchaseToEdit ? `Edit Purchase Order #${purchaseToEdit.poNumber}` : 'Create Purchase Order (PO)'}
      subtitle="Purchase order GST details automatically update GSTR-3B Input Tax Credit (ITC)"
      maxWidth="760px"
      footer={
        <>
          <div style={{ marginRight: 'auto', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <span style={{ fontSize: '12px', color: 'var(--color-neutral-600)' }}>Total PO Value: </span>
              <span style={{ fontSize: '18px', fontWeight: 800, color: 'var(--color-neutral-900)' }}>
                ₹{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            {taxMode !== 'none' && taxAmount > 0 && (
              <span style={{
                fontSize: '11.5px',
                fontWeight: 700,
                padding: '3px 9px',
                borderRadius: '9999px',
                backgroundColor: itcEligible ? '#DCFCE7' : '#FEF3C7',
                color: itcEligible ? '#166534' : '#92400E',
              }}>
                {itcEligible ? `ITC Credit: ₹${taxAmount.toLocaleString('en-IN')}` : `Ineligible GST: ₹${taxAmount.toLocaleString('en-IN')}`}
              </span>
            )}
          </div>
          <Button variant="outlined" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} isLoading={loading} type="button">
            {purchaseToEdit ? 'Save Changes' : 'Generate PO'}
          </Button>
        </>
      }
    >
      {error && (
        <div style={{
          padding: '10px 14px',
          borderRadius: 'var(--radius-md)',
          backgroundColor: 'var(--color-danger-bg)',
          color: 'var(--color-danger)',
          fontSize: '13px',
          fontWeight: 600,
        }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '12px' }}>
          <Select
            label="Select Supplier *"
            value={supplierId || (suppliers[0]?.id ?? '')}
            onChange={(e) => handleSupplierChange(e.target.value)}
            options={suppliers.map(s => ({ value: s.id, label: `${s.name} (${s.contactPerson})` }))}
          />
          <Input
            label="Supplier GSTIN (for GSTR-3B ITC)"
            placeholder="e.g. 08AAAAA0000A1Z5"
            value={supplierGstin}
            onChange={(e) => setSupplierGstin(e.target.value.toUpperCase())}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Input
            label="Supplier Invoice / Bill No."
            placeholder="e.g. TI/26-27/1042"
            value={supplierInvoiceNo}
            onChange={(e) => setSupplierInvoiceNo(e.target.value)}
          />
          <Input
            label="Supplier Invoice / PO Date"
            type="date"
            value={supplierInvoiceDate}
            onChange={(e) => setSupplierInvoiceDate(e.target.value)}
          />
        </div>

        {/* Item Addition Section */}
        <div style={{
          padding: '14px',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: 'var(--color-neutral-200)',
          border: '1px solid var(--color-neutral-300)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}>
          <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-800)' }}>
            Add Products to Purchase Order
          </span>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 0.8fr auto', gap: '10px', alignItems: 'end' }}>
            <Select
              label="Select Item"
              value={selectedProductId || (products[0]?.id ?? '')}
              onChange={(e) => handleProductChange(e.target.value)}
              options={products.map(p => ({ value: p.id, label: `${p.name} (Cur: ${p.stockQuantity} ${p.unit})` }))}
            />
            <Input
              label="Cost Price (₹)"
              type="number"
              min="0"
              step="0.01"
              value={itemCostPrice}
              onChange={(e) => setItemCostPrice(Number(e.target.value))}
            />
            <Input
              label="Sell Price / MRP (₹)"
              type="number"
              min="0"
              step="0.01"
              value={itemSellingPrice}
              onChange={(e) => setItemSellingPrice(Number(e.target.value))}
            />
            <Input
              label="Order Qty"
              type="number"
              min="1"
              value={itemQuantity}
              onChange={(e) => setItemQuantity(Number(e.target.value))}
            />
            <Button
              variant="secondary"
              icon={<Plus size={16} />}
              onClick={handleAddItem}
              type="button"
              style={{ marginBottom: '2px' }}
            >
              Add
            </Button>
          </div>
          {(() => {
            const activeProd = products.find(p => p.id === (selectedProductId || products[0]?.id));
            if (!activeProd) return null;
            return (
              <div style={{ fontSize: '11.5px', color: 'var(--color-neutral-600)' }}>
                Current catalog rate: Cost ₹{activeProd.costPrice.toLocaleString('en-IN')} • MRP ₹{activeProd.sellingPrice.toLocaleString('en-IN')}. Change Cost/Sell Price above if this refill arrived at a hiked rate — older stock stays at its old rate automatically.
                <PriceLotsBadge product={activeProd} showCost />
              </div>
            );
          })()}
        </div>

        {/* Items Table */}
        <div style={{
          maxHeight: '190px',
          overflowY: 'auto',
          border: '1px solid var(--color-neutral-300)',
          borderRadius: 'var(--radius-md)',
          backgroundColor: '#FFFFFF',
        }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--color-neutral-200)', borderBottom: '1px solid var(--color-neutral-300)' }}>
                <th style={{ padding: '8px 12px', fontSize: '12px' }}>Product</th>
                <th style={{ padding: '8px 12px', fontSize: '12px', textAlign: 'right' }}>Cost</th>
                <th style={{ padding: '8px 12px', fontSize: '12px', textAlign: 'right' }}>Sell MRP</th>
                <th style={{ padding: '8px 12px', fontSize: '12px', textAlign: 'center' }}>Qty</th>
                <th style={{ padding: '8px 12px', fontSize: '12px', textAlign: 'right' }}>Total</th>
                <th style={{ padding: '8px 12px', width: '40px' }}></th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '20px', textAlign: 'center', color: 'var(--color-neutral-500)', fontSize: '13px' }}>
                    No products added yet. Pick items above to add.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid var(--color-neutral-250)' }}>
                    <td style={{ padding: '9px 12px', fontSize: '13px', fontWeight: 600 }}>{item.productName}</td>
                    <td style={{ padding: '9px 12px', fontSize: '13px', textAlign: 'right' }}>₹{item.costPrice}</td>
                    <td style={{ padding: '9px 12px', fontSize: '13px', textAlign: 'right', color: 'var(--color-primary-800)', fontWeight: 600 }}>
                      {item.sellingPrice !== undefined ? `₹${item.sellingPrice}` : '—'}
                    </td>
                    <td style={{ padding: '9px 12px', fontSize: '13px', textAlign: 'center' }}>{item.quantity} {item.unit}</td>
                    <td style={{ padding: '9px 12px', fontSize: '13px', textAlign: 'right', fontWeight: 700 }}>₹{item.total.toLocaleString('en-IN')}</td>
                    <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--color-danger)' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* GST & GSTR-3B ITC Configuration Box */}
        <div style={{
          padding: '14px',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: '#F0FDF4',
          border: '1px solid #BBF7D0',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, color: '#064D3D', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <ReceiptText size={15} /> Purchase GST &amp; GSTR-3B Input Tax Credit (ITC)
            </span>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: isInterState ? '#0369A1' : '#047857' }}>
              {isInterState
                ? `Inter-State (${posCode}-${INDIAN_STATE_CODES[posCode] || ''}) → IGST`
                : `Intra-State (${posCode}-${INDIAN_STATE_CODES[posCode] || ''}) → CGST + SGST`}
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', justifyContent: 'space-between' }}>
            <div style={{ display: 'inline-flex', backgroundColor: '#FFFFFF', padding: '3px', borderRadius: '8px', border: '1px solid #CBD5E1', gap: '4px' }}>
              {([
                { id: 'included', label: 'GST Included' },
                { id: 'added', label: '+ GST Added' },
                { id: 'none', label: 'Without GST' },
              ] as const).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTaxMode(opt.id)}
                  style={{
                    padding: '5px 11px',
                    borderRadius: '6px',
                    border: 'none',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    backgroundColor: taxMode === opt.id ? '#064D3D' : 'transparent',
                    color: taxMode === opt.id ? '#FFFFFF' : '#334155',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {taxMode !== 'none' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>GST Rate:</span>
                  <select
                    value={taxRate}
                    onChange={(e) => setTaxRate(Number(e.target.value))}
                    style={{
                      padding: '5px 8px',
                      borderRadius: '6px',
                      border: '1px solid #CBD5E1',
                      backgroundColor: '#FFFFFF',
                      fontSize: '12px',
                      fontWeight: 700,
                    }}
                  >
                    {GST_RATES.map(r => (
                      <option key={r} value={r}>{r}% GST</option>
                    ))}
                  </select>
                </div>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#064D3D', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={itcEligible}
                    onChange={(e) => setItcEligible(e.target.checked)}
                  />
                  Eligible for GSTR-3B ITC
                </label>
              </div>
            )}
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: '8px',
            paddingTop: '6px',
            borderTop: '1px dashed #86EFAC',
            fontSize: '12px',
          }}>
            <div>
              <span style={{ color: '#475569' }}>Taxable Value:</span>{' '}
              <strong style={{ color: '#0F172A' }}>₹{taxableValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </div>
            {isInterState ? (
              <div>
                <span style={{ color: '#475569' }}>IGST ({effectiveRate}%):</span>{' '}
                <strong style={{ color: '#0369A1' }}>₹{igstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
              </div>
            ) : (
              <>
                <div>
                  <span style={{ color: '#475569' }}>CGST ({effectiveRate / 2}%):</span>{' '}
                  <strong style={{ color: '#064D3D' }}>₹{cgstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                </div>
                <div>
                  <span style={{ color: '#475569' }}>SGST ({effectiveRate / 2}%):</span>{' '}
                  <strong style={{ color: '#064D3D' }}>₹{sgstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                </div>
              </>
            )}
            <div>
              <span style={{ color: '#475569' }}>Total Bill:</span>{' '}
              <strong style={{ color: '#0F172A' }}>₹{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </div>
          </div>
        </div>

        <Input
          label="Purchase Notes & Instructions"
          placeholder="e.g. Urgent restock for hotel project"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    </Modal>
  );
};
