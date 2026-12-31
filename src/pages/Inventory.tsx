import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Warehouse, 
  ArrowUpRight, 
  ArrowDownLeft, 
  AlertTriangle, 
  History 
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Table, type TableColumn } from '../components/ui/Table';
import { dataService } from '../services/dataService';
import type { Product, StockMovement } from '../types';
import { StockAdjustmentModal } from '../crud/StockAdjustmentModal';
import { useAuth } from '../context/AuthContext';
import { PriceLotsBadge } from '../components/common/PriceLotsBadge';
import { getEffectivePriceLots } from '../utils/priceLots';

export const Inventory: React.FC = () => {
  const { isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const filterQuery = searchParams.get('filter');
  const initialMode: 'ALL' | 'LOW' | 'OUT' = 
    filterQuery === 'out' ? 'OUT' : filterQuery === 'low' ? 'LOW' : 'ALL';

  const [activeView, setActiveView] = useState<'levels' | 'movements'>('levels');
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'LOW' | 'OUT'>(initialMode);
  const [selectedProductForAdjust, setSelectedProductForAdjust] = useState<Product | null>(null);

  useEffect(() => {
    const f = searchParams.get('filter');
    if (f === 'out') setFilterMode('OUT');
    else if (f === 'low') setFilterMode('LOW');
    else if (f === 'all') setFilterMode('ALL');
  }, [searchParams]);

  const loadData = async () => {
    const [pList, mList] = await Promise.all([
      dataService.getProducts(),
      dataService.getStockMovements(),
    ]);
    setProducts(pList);
    setMovements(mList);
  };

  useEffect(() => {
    loadData();
  }, []);

  const outCount = products.filter(p => p.stockQuantity === 0).length;
  const lowCount = products.filter(p => p.stockQuantity <= p.minStockLevel && p.stockQuantity > 0).length;

  const handleFilterSelect = (mode: 'ALL' | 'LOW' | 'OUT') => {
    setFilterMode(mode);
    if (mode === 'ALL') {
      const next = new URLSearchParams(searchParams);
      next.delete('filter');
      setSearchParams(next);
    } else {
      setSearchParams({ ...Object.fromEntries(searchParams.entries()), filter: mode.toLowerCase() });
    }
  };

  const filteredProducts = products.filter(p => {
    const matchesSearch = 
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.location && p.location.toLowerCase().includes(searchQuery.toLowerCase()));

    if (filterMode === 'OUT') return matchesSearch && p.stockQuantity === 0;
    if (filterMode === 'LOW') return matchesSearch && p.stockQuantity <= p.minStockLevel && p.stockQuantity > 0;
    return matchesSearch;
  });

  const levelColumns: TableColumn<Product>[] = [
    {
      header: 'Item & SKU',
      accessor: (p) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--color-neutral-900)', fontSize: '13px' }}>
            {p.name}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)', marginTop: '2px' }}>
            SKU: {p.sku} • Location: {p.location || 'Showroom Floor'}
          </div>
        </div>
      ),
    },
    {
      header: 'Category',
      accessor: (p) => <span style={{ fontSize: '12px', color: 'var(--color-neutral-700)' }}>{p.category}</span>,
    },
    {
      header: 'Stock on Hand',
      accessor: (p) => (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div>
            <span style={{
              fontSize: '15px',
              fontWeight: 800,
              color: p.stockQuantity === 0 ? 'var(--color-danger)' : p.stockQuantity <= p.minStockLevel ? 'var(--color-warning)' : 'var(--color-neutral-900)',
            }}>
              {p.stockQuantity}
            </span>
            <span style={{ fontSize: '11px', color: 'var(--color-neutral-500)', marginLeft: '4px' }}>{p.unit}</span>
          </div>
          <PriceLotsBadge product={p} showCost={isAdmin} compact />
        </div>
      ),
      align: 'center',
    },
    {
      header: 'Threshold Limit',
      accessor: (p) => <span style={{ fontSize: '12px', color: 'var(--color-neutral-600)' }}>{p.minStockLevel} {p.unit}</span>,
      align: 'center',
    },
    ...(isAdmin ? [
      {
        header: 'Stock Valuation',
        accessor: (p: Product) => {
          const lots = getEffectivePriceLots(p);
          const valuation = lots.length > 0
            ? lots.reduce((sum, l) => sum + l.costPrice * l.quantity, 0)
            : p.costPrice * p.stockQuantity;
          return (
            <span style={{ fontWeight: 700, color: 'var(--color-neutral-800)', fontSize: '13px' }}>
              ₹{Math.round(valuation).toLocaleString('en-IN')}
            </span>
          );
        },
        align: 'right' as const,
      },
    ] : []),
    {
      header: 'Status',
      accessor: (p) => {
        if (p.stockQuantity === 0) return <Badge variant="danger">Out of Stock</Badge>;
        if (p.stockQuantity <= p.minStockLevel) return <Badge variant="warning">Low Stock</Badge>;
        return <Badge variant="success">Healthy</Badge>;
      },
      align: 'center',
    },
    {
      header: 'Adjustment',
      accessor: (p) => (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setSelectedProductForAdjust(p)}
          >
            Adjust Stock
          </Button>
        </div>
      ),
      align: 'right',
    },
  ];

  const movementColumns: TableColumn<StockMovement>[] = [
    {
      header: 'Timestamp',
      accessor: (m) => (
        <span style={{ fontSize: '12px', color: 'var(--color-neutral-600)' }}>
          {new Date(m.date).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
        </span>
      ),
    },
    {
      header: 'Product',
      accessor: (m) => (
        <span style={{ fontWeight: 700, color: 'var(--color-neutral-900)', fontSize: '13px' }}>
          {m.productName}
        </span>
      ),
    },
    {
      header: 'Movement Type',
      accessor: (m) => {
        if (m.type === 'IN') {
          return (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--color-success)', fontWeight: 700, fontSize: '12px' }}>
              <ArrowDownLeft size={14} /> Stock In (+)
            </span>
          );
        }
        if (m.type === 'OUT') {
          return (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--color-primary-800)', fontWeight: 700, fontSize: '12px' }}>
              <ArrowUpRight size={14} /> Sale Out (-)
            </span>
          );
        }
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--color-danger)', fontWeight: 700, fontSize: '12px' }}>
            <AlertTriangle size={14} /> {m.type}
          </span>
        );
      },
    },
    {
      header: 'Qty Changed',
      accessor: (m) => (
        <span style={{ fontWeight: 800, fontSize: '13px' }}>
          {m.type === 'IN' ? `+${m.quantity}` : `-${m.quantity}`}
        </span>
      ),
      align: 'center',
    },
    {
      header: 'Before → After',
      accessor: (m) => (
        <span style={{ fontSize: '12px', color: 'var(--color-neutral-600)' }}>
          {m.previousStock} → <strong>{m.newStock}</strong>
        </span>
      ),
      align: 'center',
    },
    {
      header: 'Reference & Reason',
      accessor: (m) => (
        <div>
          <span style={{ fontWeight: 600, fontSize: '12px' }}>{m.referenceId}</span>
          <span style={{ fontSize: '11px', color: 'var(--color-neutral-500)', display: 'block' }}>
            {m.reason}
          </span>
        </div>
      ),
    },
  ];

  return (
    <>
      <Header
        title="Inventory & Stock Management"
        subtitle="Live warehouse stock tracking, threshold warnings, and movement audit log"
        onSearch={setSearchQuery}
        outOfStockCount={outCount}
        lowStockCount={lowCount}
        onOutOfStockClick={() => handleFilterSelect('OUT')}
        onAlertClick={() => handleFilterSelect('LOW')}
      />

      <div style={{
        padding: '24px 28px',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
        minWidth: 0,
        maxWidth: '100%',
        boxSizing: 'border-box',
      }}>
        {/* Navigation Switcher */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={() => setActiveView('levels')}
              style={{
                padding: '8px 20px',
                borderRadius: '9999px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '13px',
                backgroundColor: activeView === 'levels' ? 'var(--color-primary-800)' : '#FFFFFF',
                color: activeView === 'levels' ? '#FFFFFF' : 'var(--color-neutral-700)',
                boxShadow: activeView === 'levels' ? '0 2px 8px rgba(6, 77, 61, 0.25)' : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all var(--transition-fast)',
              }}
            >
              <Warehouse size={15} color={activeView === 'levels' ? '#FFFFFF' : 'var(--color-neutral-600)'} />
              <span>Stock Quantities</span>
            </button>

            <button
              onClick={() => setActiveView('movements')}
              style={{
                padding: '8px 20px',
                borderRadius: '9999px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '13px',
                backgroundColor: activeView === 'movements' ? 'var(--color-primary-800)' : '#FFFFFF',
                color: activeView === 'movements' ? '#FFFFFF' : 'var(--color-neutral-700)',
                boxShadow: activeView === 'movements' ? '0 2px 8px rgba(6, 77, 61, 0.25)' : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all var(--transition-fast)',
              }}
            >
              <History size={15} color={activeView === 'movements' ? '#FFFFFF' : 'var(--color-neutral-600)'} />
              <span>Movement Audit Trail ({movements.length})</span>
            </button>
          </div>

          {activeView === 'levels' && (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => handleFilterSelect('ALL')}
                style={{
                  padding: '6px 14px',
                  borderRadius: '9999px',
                  border: '1px solid var(--color-neutral-300)',
                  backgroundColor: filterMode === 'ALL' ? 'var(--color-neutral-800)' : '#FFFFFF',
                  color: filterMode === 'ALL' ? '#FFFFFF' : 'var(--color-neutral-700)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                All ({products.length})
              </button>
              <button
                type="button"
                onClick={() => handleFilterSelect('LOW')}
                style={{
                  padding: '6px 14px',
                  borderRadius: '9999px',
                  border: '1px solid #fcd34d',
                  backgroundColor: filterMode === 'LOW' ? 'var(--color-warning)' : 'var(--color-warning-bg)',
                  color: filterMode === 'LOW' ? '#FFFFFF' : 'var(--color-warning)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Low Stock ({lowCount})
              </button>
              <button
                type="button"
                onClick={() => handleFilterSelect('OUT')}
                style={{
                  padding: '6px 14px',
                  borderRadius: '9999px',
                  border: '1px solid #fca5a5',
                  backgroundColor: filterMode === 'OUT' ? 'var(--color-danger)' : 'var(--color-danger-bg)',
                  color: filterMode === 'OUT' ? '#FFFFFF' : 'var(--color-danger)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Out of Stock ({outCount})
              </button>
            </div>
          )}
        </div>

        {/* Active Content Table */}
        {activeView === 'levels' ? (
          <Table
            columns={levelColumns}
            data={filteredProducts}
            keyExtractor={(p) => p.id}
            emptyMessage="No stock items match your filter."
          />
        ) : (
          <Table
            columns={movementColumns}
            data={movements}
            keyExtractor={(m) => m.id}
            emptyMessage="No stock movement audit records found."
          />
        )}
      </div>

      <StockAdjustmentModal
        isOpen={!!selectedProductForAdjust}
        onClose={() => setSelectedProductForAdjust(null)}
        onSuccess={loadData}
        product={selectedProductForAdjust}
      />
    </>
  );
};
