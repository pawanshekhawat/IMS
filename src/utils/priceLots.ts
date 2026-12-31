import type { Product, ProductPriceLot } from '../types';

const r2 = (n: number): number => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

/**
 * Returns active (qty > 0) price lots sorted FIFO (oldest first).
 * Falls back cleanly to a single synthetic lot derived from the product's
 * headline cost/selling price when no multi-lot breakdown has been saved yet.
 */
export function getEffectivePriceLots(product: Product): ProductPriceLot[] {
  const totalQty = Math.max(0, Number(product.stockQuantity || 0));
  if (totalQty <= 0) return [];

  const stored = (product.priceLots || [])
    .filter(l => Number(l.quantity) > 0)
    .map(l => ({
      id: l.id,
      costPrice: r2(l.costPrice),
      sellingPrice: r2(l.sellingPrice),
      quantity: Math.max(0, Number(l.quantity)),
      receivedAt: l.receivedAt || product.createdAt,
    }))
    .sort((a, b) => new Date(a.receivedAt).getTime() - new Date(b.receivedAt).getTime());

  if (stored.length === 0) {
    return [
      {
        id: `lot_base_${product.id}`,
        costPrice: r2(product.costPrice),
        sellingPrice: r2(product.sellingPrice),
        quantity: totalQty,
        receivedAt: product.createdAt,
      },
    ];
  }

  // Merge exact (costPrice, sellingPrice) duplicates if any exist
  const merged: ProductPriceLot[] = [];
  for (const lot of stored) {
    const existing = merged.find(
      m => Math.abs(m.costPrice - lot.costPrice) < 0.01 && Math.abs(m.sellingPrice - lot.sellingPrice) < 0.01
    );
    if (existing) {
      existing.quantity = r2(existing.quantity + lot.quantity);
    } else {
      merged.push({ ...lot });
    }
  }

  // Keep sum reconciled with product.stockQuantity so UI and DB never drift
  const lotSum = merged.reduce((sum, l) => sum + l.quantity, 0);
  if (Math.abs(lotSum - totalQty) > 0.001) {
    if (lotSum < totalQty) {
      const diff = r2(totalQty - lotSum);
      const last = merged[merged.length - 1];
      last.quantity = r2(last.quantity + diff);
    } else {
      let excess = r2(lotSum - totalQty);
      for (let i = merged.length - 1; i >= 0 && excess > 0; i--) {
        const take = Math.min(merged[i].quantity, excess);
        merged[i].quantity = r2(merged[i].quantity - take);
        excess = r2(excess - take);
      }
      return merged.filter(l => l.quantity > 0);
    }
  }

  return merged;
}

/**
 * Returns lots grouped by distinct sellingPrice (for POS rate selection).
 * If two lots share the exact same sellingPrice (only cost differs), FIFO handles cost silently.
 */
export function getSellableRateOptions(product: Product): ProductPriceLot[] {
  const lots = getEffectivePriceLots(product);
  const bySellRate: ProductPriceLot[] = [];
  for (const lot of lots) {
    const match = bySellRate.find(x => Math.abs(x.sellingPrice - lot.sellingPrice) < 0.01);
    if (match) {
      match.quantity = r2(match.quantity + lot.quantity);
    } else {
      bySellRate.push({ ...lot });
    }
  }
  return bySellRate;
}

export function hasMultiplePriceLots(product: Product): boolean {
  return getEffectivePriceLots(product).length > 1;
}

export function hasMultipleSellingRates(product: Product): boolean {
  return getSellableRateOptions(product).length > 1;
}

export function formatSellingPriceDisplay(product: Product): string {
  const rates = getSellableRateOptions(product);
  if (rates.length <= 1) {
    return `₹${Number(product.sellingPrice || 0).toLocaleString('en-IN')}`;
  }
  const prices = rates.map(r => r.sellingPrice);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return `₹${min.toLocaleString('en-IN')} – ₹${max.toLocaleString('en-IN')}`;
}

export function applyLotStockIn(
  currentLots: ProductPriceLot[],
  qtyToAdd: number,
  costPrice: number,
  sellingPrice: number,
  receivedAt?: string
): ProductPriceLot[] {
  const lots = currentLots.map(l => ({ ...l }));
  const cleanCost = r2(costPrice);
  const cleanSell = r2(sellingPrice);
  const addQty = r2(qtyToAdd);
  if (addQty <= 0) return lots;

  const matching = lots.find(
    l => Math.abs(l.costPrice - cleanCost) < 0.01 && Math.abs(l.sellingPrice - cleanSell) < 0.01
  );
  if (matching) {
    matching.quantity = r2(matching.quantity + addQty);
  } else {
    lots.push({
      id: `lot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      costPrice: cleanCost,
      sellingPrice: cleanSell,
      quantity: addQty,
      receivedAt: receivedAt || new Date().toISOString(),
    });
  }
  return lots.filter(l => l.quantity > 0);
}

export function applyLotStockOut(
  currentLots: ProductPriceLot[],
  qtyToRemove: number,
  target?: { lotId?: string; sellingPrice?: number; costPrice?: number }
): ProductPriceLot[] {
  const lots = currentLots.map(l => ({ ...l }));
  let remaining = r2(qtyToRemove);
  if (remaining <= 0) return lots;

  const takeFrom = (predicate: (l: ProductPriceLot) => boolean) => {
    for (const lot of lots) {
      if (remaining <= 0) break;
      if (lot.quantity <= 0 || !predicate(lot)) continue;
      const take = Math.min(lot.quantity, remaining);
      lot.quantity = r2(lot.quantity - take);
      remaining = r2(remaining - take);
    }
  };

  if (target?.lotId) {
    takeFrom(l => l.id === target.lotId);
  }
  if (remaining > 0 && target?.sellingPrice !== undefined && target?.costPrice !== undefined) {
    takeFrom(
      l =>
        Math.abs(l.sellingPrice - r2(target.sellingPrice!)) < 0.01 &&
        Math.abs(l.costPrice - r2(target.costPrice!)) < 0.01
    );
  }
  if (remaining > 0 && target?.sellingPrice !== undefined) {
    takeFrom(l => Math.abs(l.sellingPrice - r2(target.sellingPrice!)) < 0.01);
  }
  if (remaining > 0) {
    takeFrom(() => true); // FIFO fallback across remaining lots
  }

  return lots.filter(l => l.quantity > 0);
}
