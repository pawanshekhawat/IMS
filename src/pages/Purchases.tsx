import React, { useState, useEffect } from 'react';
import { CheckCircle, PackageCheck, CreditCard, Trash2, Edit3 } from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Table, type TableColumn } from '../components/ui/Table';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { DeleteRecordModal } from '../crud/DeleteRecordModal';
import { dataService } from '../services/dataService';
import type { Purchase, Supplier, Product } from '../types';
import { PurchaseCrudModal } from '../crud/PurchaseCrudModal';
import { useAuth } from '../context/AuthContext';

export const Purchases: React.FC = () => {
  const { isAdmin } = useAuth();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [poToEdit, setPoToEdit] = useState<Purchase | null>(null);
  const [receivingId, setReceivingId] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);

  // Deletion & History Clear State
  const [poToDelete, setPoToDelete] = useState<Purchase | null>(null);
  const [batchClearPoOpen, setBatchClearPoOpen] = useState<boolean>(false);

  // Custom confirmation modal state
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: React.ReactNode;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'primary' | 'info';
    isAlertOnly?: boolean;
    onConfirm?: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
  });

  const showNotice = (title: string, message: string, variant: 'warning' | 'danger' | 'info' = 'warning') => {
    setConfirmDialog({
      isOpen: true,
      title,
      message,
      confirmText: 'OK',
      variant,
      isAlertOnly: true,
      onConfirm: () => setConfirmDialog(prev => ({ ...prev, isOpen: false })),
    });
  };

  const loadData = async () => {
    const [pList, sList, prList] = await Promise.all([
      dataService.getPurchases(),
      dataService.getSuppliers(),
      dataService.getProducts(),
    ]);
    setPurchases(pList);
    setSuppliers(sList);
    setProducts(prList);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReceiveStock = (po: Purchase) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Receive Purchase Stock',
      message: `Receive incoming stock for PO ${po.poNumber}?\n\nThis will automatically add the ordered fixture quantities to your live showroom inventory.`,
      confirmText: 'Receive & Inward Stock',
      variant: 'primary',
      isAlertOnly: false,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setReceivingId(po.id);
        try {
          await dataService.receivePurchase(po.id);
          await loadData();
        } catch (err: any) {
          showNotice('Stock Receive Failed', err.message || 'Failed to receive stock', 'danger');
        } finally {
          setReceivingId(null);
        }
      },
    });
  };

  const handleUpdatePayment = (po: Purchase, status: 'Paid' | 'Pending') => {
    const actionLabel = status === 'Paid' ? 'mark as Paid' : 'revert to Pending';
    setConfirmDialog({
      isOpen: true,
      title: `Update Payment Status (${status})`,
      message: `Are you sure you want to ${actionLabel} payment of ₹${po.totalAmount.toLocaleString('en-IN')} for ${po.poNumber} (${po.supplierName})?`,
      confirmText: status === 'Paid' ? 'Confirm Paid' : 'Set to Pending',
      variant: status === 'Paid' ? 'primary' : 'warning',
      isAlertOnly: false,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setPayingId(po.id);
        try {
          await dataService.updatePurchasePaymentStatus(po.id, status);
          await loadData();
        } catch (err: any) {
          showNotice('Payment Update Failed', err.message || 'Failed to update payment status', 'danger');
        } finally {
          setPayingId(null);
        }
      },
    });
  };

  const filteredPurchases = purchases.filter(p =>
    p.poNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.supplierName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const [y, m, d] = dateStr.split('-');
      if (!y || !m || !d) return dateStr;
      const date = new Date(Number(y), Number(m) - 1, Number(d));
      return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  const columns: TableColumn<Purchase>[] = [
    {
      header: 'PO Number & Date',
      width: '170px',
      accessor: (p) => (
        <div style={{ whiteSpace: 'nowrap' }}>
          <span style={{ fontWeight: 800, color: 'var(--color-primary-800)', fontSize: '13px' }}>
            {p.poNumber}
          </span>
          <span style={{ fontSize: '11px', color: 'var(--color-neutral-500)', display: 'block', marginTop: '2px' }}>
            Ordered: {formatDate(p.orderDate)}
          </span>
        </div>
      ),
    },
    {
      header: 'Vendor / Supplier',
      width: '200px',
      accessor: (p) => (
        <div style={{ fontWeight: 700, color: 'var(--color-neutral-900)', fontSize: '13px', lineHeight: 1.3 }}>
          {p.supplierName}
        </div>
      ),
    },
    {
      header: 'Items Ordered',
      accessor: (p) => (
        <div>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-neutral-800)' }}>
            {p.items.length} {p.items.length === 1 ? 'product line' : 'product lines'}
          </span>
          <div style={{
            fontSize: '11px',
            color: 'var(--color-neutral-500)',
            marginTop: '2px',
            lineHeight: 1.3,
            maxWidth: '320px',
          }}>
            {p.items.map(i => `${i.productName} (x${i.quantity})`).join(', ')}
          </div>
        </div>
      ),
    },
    {
      header: 'Total Value',
      width: '150px',
      accessor: (p) => (
        <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
          <span style={{ fontWeight: 800, color: 'var(--color-neutral-900)', fontSize: '14px' }}>
            ₹{p.totalAmount.toLocaleString('en-IN')}
          </span>
          {p.taxMode === 'none' ? (
            <div style={{ fontSize: '10.5px', color: '#64748B', fontWeight: 600 }}>Without GST</div>
          ) : p.taxAmount && p.taxAmount > 0 ? (
            <div style={{ fontSize: '10.5px', color: p.itcEligible !== false ? '#15803D' : '#B45309', fontWeight: 700 }}>
              {p.itcEligible !== false ? `ITC: ₹${p.taxAmount.toLocaleString('en-IN')}` : `GST: ₹${p.taxAmount.toLocaleString('en-IN')}`} ({p.taxRate || 18}%)
            </div>
          ) : null}
          {p.supplierInvoiceNo && (
            <div style={{ fontSize: '10px', color: 'var(--color-neutral-500)' }}>Bill: {p.supplierInvoiceNo}</div>
          )}
        </div>
      ),
      align: 'right',
    },
    {
      header: 'Order Status',
      width: '150px',
      accessor: (p) => (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', whiteSpace: 'nowrap' }}>
          {p.status === 'Received' ? (
            <>
              <Badge variant="success">Stock Received</Badge>
              {p.receivedDate && (
                <span style={{ fontSize: '11px', color: 'var(--color-neutral-500)', fontWeight: 500 }}>
                  Rcvd: {formatDate(p.receivedDate)}
                </span>
              )}
            </>
          ) : (
            <>
              <Badge variant="warning">Awaiting Delivery</Badge>
              <span style={{ fontSize: '11px', color: 'var(--color-neutral-500)', fontWeight: 500 }}>
                In Transit
              </span>
            </>
          )}
        </div>
      ),
      align: 'center',
    },
    {
      header: 'Payment',
      width: '130px',
      accessor: (p) => (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={() => handleUpdatePayment(p, p.paymentStatus === 'Paid' ? 'Pending' : 'Paid')}
            title={p.paymentStatus === 'Paid' ? 'Click to revert payment status' : 'Click to record payment made'}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: 0,
              display: 'inline-flex',
            }}
          >
            <Badge variant={p.paymentStatus === 'Paid' ? 'success' : 'warning'}>
              {p.paymentStatus === 'Paid' ? '✓ Paid' : 'Pending'}
            </Badge>
          </button>
        </div>
      ),
      align: 'center',
    },
    {
      header: 'Actions',
      width: '160px',
      accessor: (p) => (
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', whiteSpace: 'nowrap' }}>
          {p.status !== 'Received' ? (
            <Button
              variant="tertiary"
              size="sm"
              icon={<PackageCheck size={14} />}
              isLoading={receivingId === p.id}
              onClick={() => handleReceiveStock(p)}
            >
              Inward Stock
            </Button>
          ) : p.paymentStatus !== 'Paid' ? (
            <Button
              variant="primary"
              size="sm"
              icon={<CreditCard size={14} color="#FFFFFF" />}
              isLoading={payingId === p.id}
              onClick={() => handleUpdatePayment(p, 'Paid')}
              title="Record payment made to supplier"
            >
              Mark Paid
            </Button>
          ) : (
            <span style={{
              fontSize: '12px',
              color: 'var(--color-success)',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}>
              <CheckCircle size={15} /> Settled
            </span>
          )}

          {isAdmin && (
            <Button
              variant="outlined"
              size="sm"
              icon={<Edit3 size={13} />}
              onClick={() => {
                setPoToEdit(p);
                setIsModalOpen(true);
              }}
              title="Edit Purchase Order & GST / ITC Details"
              style={{ marginLeft: '6px' }}
            >
              Edit
            </Button>
          )}

          {isAdmin && (
            <Button
              variant="danger"
              size="sm"
              icon={<Trash2 size={13} />}
              onClick={() => setPoToDelete(p)}
              title="Delete Purchase Order"
              style={{ marginLeft: '6px' }}
            >
              Delete
            </Button>
          )}
        </div>
      ),
      align: 'right',
    },
  ];

  return (
    <>
      <Header
        title="Purchase Orders (PO)"
        subtitle="Manage restock orders, incoming shipments, and auto-inward into stock"
        quickActionLabel="Create PO"
        onQuickAction={() => {
          setPoToEdit(null);
          setIsModalOpen(true);
        }}
        onSearch={setSearchQuery}
      />

      <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {isAdmin && purchases.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
            <Button
              variant="outlined"
              size="sm"
              icon={<Trash2 size={13} color="#DC2626" />}
              onClick={() => setBatchClearPoOpen(true)}
              style={{ borderColor: 'rgba(239, 68, 68, 0.4)', color: '#DC2626', fontWeight: 700 }}
            >
              Clear Complete Purchase History ({purchases.length} Orders)
            </Button>
          </div>
        )}

        <Table
          columns={columns}
          data={filteredPurchases}
          keyExtractor={(p) => p.id}
          emptyMessage="No purchase orders recorded yet."
        />
      </div>

      <PurchaseCrudModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setPoToEdit(null);
        }}
        onSuccess={loadData}
        suppliers={suppliers}
        products={products}
        purchaseToEdit={poToEdit}
      />

      {/* Delete Single PO with Stock Choice */}
      {poToDelete && (
        <DeleteRecordModal
          isOpen={!!poToDelete}
          onClose={() => setPoToDelete(null)}
          title={`Delete PO #${poToDelete.poNumber}`}
          subtitle={`Supplier: ${poToDelete.supplierName} • Total Value: ₹${poToDelete.totalAmount.toLocaleString('en-IN')}`}
          recordType="purchase"
          onConfirm={async (adjustStock) => {
            const id = poToDelete.id;
            setPurchases(prev => prev.filter(p => p.id !== id));
            await dataService.deletePurchase(id, adjustStock);
            await loadData();
          }}
        />
      )}

      {/* Batch Clear All POs with Stock Choice */}
      {batchClearPoOpen && (
        <DeleteRecordModal
          isOpen={batchClearPoOpen}
          onClose={() => setBatchClearPoOpen(false)}
          title="Clear Complete Purchase History"
          subtitle={`This will delete all ${purchases.length} purchase orders from cloud database`}
          recordType="purchase"
          isBatch={true}
          onConfirm={async (adjustStock) => {
            setPurchases([]);
            await dataService.clearAllPurchases(adjustStock);
            await loadData();
          }}
        />
      )}

      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
        variant={confirmDialog.variant}
        isAlertOnly={confirmDialog.isAlertOnly}
      />
    </>
  );
};
