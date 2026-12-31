import React from 'react';
import type { Product } from '../../types';
import { getEffectivePriceLots, getSellableRateOptions } from '../../utils/priceLots';

interface PriceLotsBadgeProps {
  product: Product;
  /** When true, displays each distinct (cost + sell) lot; when false, merges by sellingPrice */
  showCost?: boolean;
  compact?: boolean;
}

export const PriceLotsBadge: React.FC<PriceLotsBadgeProps> = ({
  product,
  showCost = false,
  compact = false,
}) => {
  const lots = showCost ? getEffectivePriceLots(product) : getSellableRateOptions(product);
  if (lots.length <= 1) return null;

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '4px',
        marginTop: compact ? '3px' : '5px',
      }}
    >
      {lots.map((lot) => (
        <span
          key={lot.id}
          title={
            showCost
              ? `${lot.quantity} ${product.unit} • Cost ₹${lot.costPrice} • MRP ₹${lot.sellingPrice}`
              : `${lot.quantity} ${product.unit} @ ₹${lot.sellingPrice}`
          }
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            padding: compact ? '1px 5px' : '2px 7px',
            borderRadius: '999px',
            fontSize: compact ? '10px' : '10.5px',
            fontWeight: 700,
            backgroundColor: '#FEF3C7',
            color: '#92400E',
            border: '1px solid #FDE68A',
            lineHeight: 1.3,
            whiteSpace: 'nowrap',
          }}
        >
          <span>{lot.quantity}</span>
          <span>@</span>
          <span>₹{lot.sellingPrice.toLocaleString('en-IN')}</span>
          {showCost && (
            <span style={{ opacity: 0.78, fontWeight: 600 }}>
              (Cost ₹{lot.costPrice.toLocaleString('en-IN')})
            </span>
          )}
        </span>
      ))}
    </div>
  );
};
