import React, { useState, useEffect } from 'react';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Button } from '../components/ui/Button';
import type { Product } from '../types';
import { dataService } from '../services/dataService';
import { getEffectivePriceLots } from '../utils/priceLots';

interface StockAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  product: Product | null;
}

export const StockAdjustmentModal: React.FC<StockAdjustmentModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  product,
}) => {
  const [adjustmentType, setAdjustmentType] = useState<'IN' | 'OUT' | 'DAMAGE'>('IN');
  const [quantity, setQuantity] = useState(1);
  const [costPriceInput, setCostPriceInput] = useState(0);
  const [sellingPriceInput, setSellingPriceInput] = useState(0);
  const [selectedLotId, setSelectedLotId] = useState('');
  const [reason, setReason] = useState('Physical audit stock correction');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !product) return;
    setAdjustmentType('IN');
    setQuantity(1);
    setCostPriceInput(product.costPrice || 0);
    setSellingPriceInput(product.sellingPrice || 0);
    setSelectedLotId('');
    setReason('Physical audit stock correction');
    setError('');
  }, [isOpen, product]);

  if (!product) return null;

  const activeLots = getEffectivePriceLots(product);
  const currentStock = product.stockQuantity;
  let previewStock = currentStock;
  if (adjustmentType === 'IN') previewStock += quantity;
  else previewStock = Math.max(0, currentStock - quantity);

  const isNewRate =
    adjustmentType === 'IN' &&
    (Math.abs(costPriceInput - product.costPrice) >= 0.01 ||
      Math.abs(sellingPriceInput - product.sellingPrice) >= 0.01);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quantity <= 0) {
      setError('Quantity must be greater than 0');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const signedQty = adjustmentType === 'IN' ? quantity : -quantity;
      const options =
        adjustmentType === 'IN'
          ? { costPrice: costPriceInput, sellingPrice: sellingPriceInput }
          : selectedLotId
          ? { lotId: selectedLotId }
          : undefined;

      await dataService.adjustStock(product.id, signedQty, adjustmentType, reason, options);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to adjust stock');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Adjust Inventory Stock"
      subtitle={`Product: ${product.name} (${product.sku})`}
      maxWidth="540px"
      footer={
        <>
          <Button variant="outlined" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} isLoading={loading} type="button">
            Confirm Adjustment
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

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Stock visual indicator */}
        <div style={{
          padding: '14px 18px',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: 'var(--color-neutral-200)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <div>
            <span style={{ fontSize: '12px', color: 'var(--color-neutral-500)', display: 'block' }}>Current Stock</span>
            <span style={{ fontSize: '18px', fontWeight: 800, color: 'var(--color-neutral-900)' }}>
              {currentStock} {product.unit}
            </span>
          </div>
          <div style={{ fontSize: '20px', color: 'var(--color-neutral-400)' }}>→</div>
          <div>
            <span style={{ fontSize: '12px', color: 'var(--color-neutral-500)', display: 'block' }}>New Calculated Stock</span>
            <span style={{ fontSize: '18px', fontWeight: 800, color: 'var(--color-primary-800)' }}>
              {previewStock} {product.unit}
            </span>
          </div>
        </div>

        {/* Active Price Lots overview */}
        {activeLots.length > 0 && (
          <div style={{
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: '#FFFBEB',
            border: '1px solid #FDE68A',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}>
            <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#92400E' }}>
              Active Stock by Rate ({activeLots.length} {activeLots.length === 1 ? 'price level' : 'price levels'}):
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {activeLots.map((lot, i) => (
                <span
                  key={lot.id}
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 700,
                    padding: '3px 8px',
                    borderRadius: '999px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #FCD34D',
                    color: '#78350F',
                  }}
                >
                  {i === 0 && activeLots.length > 1 ? 'Oldest: ' : ''}
                  {lot.quantity} {product.unit} @ MRP ₹{lot.sellingPrice.toLocaleString('en-IN')} (Cost ₹{lot.costPrice.toLocaleString('en-IN')})
                </span>
              ))}
            </div>
          </div>
        )}

        <Select
          label="Adjustment Action"
          value={adjustmentType}
          onChange={(e) => setAdjustmentType(e.target.value as 'IN' | 'OUT' | 'DAMAGE')}
          options={[
            { value: 'IN', label: 'Stock In (+) / Refill or Found Stock' },
            { value: 'OUT', label: 'Stock Out (-) / Internal Consumption' },
            { value: 'DAMAGE', label: 'Damaged / Broken Sample (-)' },
          ]}
        />

        <Input
          label="Adjustment Quantity *"
          type="number"
          min="1"
          value={quantity}
          onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
          required
        />

        {adjustmentType === 'IN' && (
          <div style={{
            padding: '12px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: '#F0FDF4',
            border: '1px solid #BBF7D0',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <Input
                label="Cost Price for This Stock (₹)"
                type="number"
                min="0"
                step="0.01"
                value={costPriceInput}
                onChange={(e) => setCostPriceInput(Math.max(0, Number(e.target.value)))}
              />
              <Input
                label="Selling Price / MRP (₹)"
                type="number"
                min="0"
                step="0.01"
                value={sellingPriceInput}
                onChange={(e) => setSellingPriceInput(Math.max(0, Number(e.target.value)))}
              />
            </div>
            <span style={{ fontSize: '11.5px', fontWeight: 600, color: isNewRate ? '#92400E' : '#047857' }}>
              {isNewRate && currentStock > 0
                ? `Price changed: existing ${currentStock} ${product.unit} will keep its original rate, and +${quantity} ${product.unit} will be tracked separately at MRP ₹${sellingPriceInput}.`
                : `Same rate as current stock — quantities will combine into the matching price lot.`}
            </span>
          </div>
        )}

        {adjustmentType !== 'IN' && activeLots.length > 1 && (
          <Select
            label="Deduct From Which Price Lot?"
            value={selectedLotId}
            onChange={(e) => setSelectedLotId(e.target.value)}
            options={[
              { value: '', label: 'Auto (Oldest FIFO lot first)' },
              ...activeLots.map(l => ({
                value: l.id,
                label: `${l.quantity} ${product.unit} @ MRP ₹${l.sellingPrice} (Cost ₹${l.costPrice})`,
              })),
            ]}
          />
        )}

        <Input
          label="Reason / Audit Note *"
          placeholder="e.g. Physical stock count check, new batch rate hike"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
        />
      </form>
    </Modal>
  );
};
