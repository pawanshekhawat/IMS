import React, { useState, useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  Receipt, 
  Printer, 
  ShoppingCart, 
  Barcode, 
  History,
  Edit3,
  IndianRupee,
  AlertCircle,
  Clock,
  User,
  ArrowUpDown,
  MessageCircle,
  RotateCcw
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import { Table, type TableColumn } from '../components/ui/Table';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { dataService } from '../services/dataService';
import type { Product, ProductPriceLot, Customer, Sale, SaleItem, Quotation } from '../types';
import { SaleCheckoutModal } from '../crud/SaleCheckoutModal';
import { InvoicePrintModal } from '../crud/InvoicePrintModal';
import { DeleteRecordModal } from '../crud/DeleteRecordModal';
import { InvoiceEditModal } from '../crud/InvoiceEditModal';
import { InvoiceReturnModal } from '../crud/InvoiceReturnModal';
import { ReceivePaymentModal } from '../crud/ReceivePaymentModal';
import { CustomerDetailsModal } from '../crud/CustomerDetailsModal';
import { WhatsAppComposeModal } from '../crud/WhatsAppComposeModal';
import { buildPendingPaymentWhatsAppMessage } from '../utils/whatsapp';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/ui/Modal';
import { PriceLotsBadge } from '../components/common/PriceLotsBadge';
import { getSellableRateOptions, formatSellingPriceDisplay } from '../utils/priceLots';

export const SalesBilling: React.FC = () => {
  const { isAdmin } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'pos' | 'history' | 'pending'>(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t === 'pending') return 'pending';
    if (t === 'history') return 'history';
    if (typeof window !== 'undefined' && window.innerWidth <= 960) return 'history';
    return 'pos';
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [salesHistory, setSalesHistory] = useState<Sale[]>([]);
  
  // Separate GST vs Without-GST POS Billing Mode
  const [billingMode, setBillingMode] = useState<'gst' | 'non_gst'>('gst');
  const [showAllCatalogInMode, setShowAllCatalogInMode] = useState<boolean>(false);
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'GST' | 'NON_GST'>('ALL');
  const [historySearch, setHistorySearch] = useState<string>('');
  const [historySortBy, setHistorySortBy] = useState<
    'date_desc' | 'date_asc' | 'inv_desc' | 'inv_asc' | 'amount_desc' | 'amount_asc' | 'customer_asc'
  >('date_desc');
  const [checkoutInitialCustomer, setCheckoutInitialCustomer] = useState<{
    customerId?: string;
    customerName?: string;
    customerPhone?: string;
  } | null>(null);

  // POS Cart State
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [searchFilter, setSearchFilter] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [barcodeScanInput, setBarcodeScanInput] = useState('');

  // Modals
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [saleForPrint, setSaleForPrint] = useState<Sale | null>(null);

  // Invoice Edit & Payment Collection State
  const [saleForEdit, setSaleForEdit] = useState<Sale | null>(null);
  const [saleForReturn, setSaleForReturn] = useState<Sale | null>(null);
  const [saleForReceivePayment, setSaleForReceivePayment] = useState<Sale | null>(null);
  const [customerForDetails, setCustomerForDetails] = useState<Customer | null>(null);
  const [saleForWhatsApp, setSaleForWhatsApp] = useState<Sale | null>(null);
  const [productForLotPick, setProductForLotPick] = useState<Product | null>(null);

  // Pending Tab Filters
  const [pendingFilter, setPendingFilter] = useState<'ALL' | 'PARTIAL' | 'PENDING'>('ALL');
  const [pendingSearch, setPendingSearch] = useState<string>('');
  const [pendingSortBy, setPendingSortBy] = useState<
    'date_desc' | 'date_asc' | 'due_desc' | 'due_asc' | 'inv_desc' | 'inv_asc' | 'customer_asc'
  >('date_desc');

  // Invoice Deletion & History Clear State
  const [saleToDelete, setSaleToDelete] = useState<Sale | null>(null);
  const [batchClearSalesOpen, setBatchClearSalesOpen] = useState<boolean>(false);

  // Custom Confirmation / Alert Popup Dialog State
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
    const [pList, cList, sList] = await Promise.all([
      dataService.getProducts(),
      dataService.getCustomers(),
      dataService.getSales(),
    ]);
    setProducts(pList);
    setCustomers(cList);
    setSalesHistory(sList);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'pending') {
      setActiveTab('pending');
    } else if (tabParam === 'history') {
      setActiveTab('history');
    }
  }, [searchParams]);

  // Support converting a Quotation into a POS Bill
  useEffect(() => {
    const state = location.state as { fromQuotation?: Quotation } | null;
    if (state?.fromQuotation) {
      const q = state.fromQuotation;
      setActiveTab('pos');
      setBillingMode(q.taxMode === 'none' ? 'non_gst' : 'gst');
      setShowAllCatalogInMode(true);
      const mappedCart: SaleItem[] = (q.items || [])
        .filter(i => i.productId)
        .map(i => ({
          productId: i.productId as string,
          productName: i.productName,
          sku: i.sku,
          unitPrice: i.unitPrice,
          costPrice: i.costPrice || 0,
          quantity: i.quantity,
          unit: i.unit,
          total: i.total,
        }));
      if (mappedCart.length > 0) {
        setCart(mappedCart);
      }
      setCheckoutInitialCustomer({
        customerId: q.customerId,
        customerName: q.customerName,
        customerPhone: q.customerPhone,
      });
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const getCartLineKey = (item: Pick<SaleItem, 'productId' | 'lotId' | 'unitPrice'>) =>
    `${item.productId}::${item.lotId || ''}::${Number(item.unitPrice || 0).toFixed(2)}`;

  const addLotToCart = (product: Product, lot: ProductPriceLot) => {
    const lotKey = getCartLineKey({ productId: product.id, lotId: lot.id, unitPrice: lot.sellingPrice });
    const existingIndex = cart.findIndex(item => getCartLineKey(item) === lotKey);
    const totalProdQtyInCart = cart
      .filter(i => i.productId === product.id)
      .reduce((s, i) => s + i.quantity, 0);

    if (totalProdQtyInCart >= product.stockQuantity) {
      showNotice('Stock Limit Reached', `Cannot add more than total available stock (${product.stockQuantity} ${product.unit})!`, 'warning');
      return;
    }

    if (existingIndex > -1) {
      const existing = cart[existingIndex];
      if (existing.quantity >= lot.quantity) {
        showNotice('Lot Stock Limit Reached', `Only ${lot.quantity} ${product.unit} available at ₹${lot.sellingPrice.toLocaleString('en-IN')}.`, 'warning');
        return;
      }
      const updated = [...cart];
      updated[existingIndex].quantity += 1;
      updated[existingIndex].total = updated[existingIndex].quantity * updated[existingIndex].unitPrice;
      setCart(updated);
    } else {
      setCart([
        ...cart,
        {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          unitPrice: lot.sellingPrice,
          costPrice: lot.costPrice,
          quantity: 1,
          unit: product.unit,
          total: lot.sellingPrice,
          lotId: lot.id,
        }
      ]);
    }
  };

  const handleAddToCart = (product: Product) => {
    if (product.stockQuantity <= 0) {
      showNotice('Item Out of Stock', `Cannot add "${product.name}" - Item is currently out of stock!`, 'warning');
      return;
    }

    const rateOptions = getSellableRateOptions(product);
    if (rateOptions.length > 1) {
      setProductForLotPick(product);
      return;
    }

    const singleLot: ProductPriceLot = rateOptions[0] || {
      id: `lot_base_${product.id}`,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      quantity: product.stockQuantity,
      receivedAt: product.createdAt,
    };
    addLotToCart(product, singleLot);
  };

  const handleUpdateQuantity = (lineKey: string, delta: number) => {
    const existingIndex = cart.findIndex(item => getCartLineKey(item) === lineKey);
    if (existingIndex === -1) return;

    const target = cart[existingIndex];
    const product = products.find(p => p.id === target.productId);
    const currentQty = target.quantity;
    const newQty = currentQty + delta;

    if (newQty <= 0) {
      setCart(cart.filter(item => getCartLineKey(item) !== lineKey));
      return;
    }

    if (product && delta > 0) {
      const rateOptions = getSellableRateOptions(product);
      const matchedLot = rateOptions.find(
        l => l.id === target.lotId || Math.abs(l.sellingPrice - target.unitPrice) < 0.01
      );
      const maxForLot = matchedLot ? matchedLot.quantity : product.stockQuantity;
      if (newQty > maxForLot) {
        showNotice('Rate Stock Limit Reached', `Only ${maxForLot} ${product.unit} available at ₹${target.unitPrice.toLocaleString('en-IN')}!`, 'warning');
        return;
      }
      const totalOtherQty = cart
        .filter((i, idx) => i.productId === product.id && idx !== existingIndex)
        .reduce((s, i) => s + i.quantity, 0);
      if (totalOtherQty + newQty > product.stockQuantity) {
        showNotice('Stock Limit Reached', `Cannot exceed total available stock of ${product.stockQuantity} ${product.unit}!`, 'warning');
        return;
      }
    }

    const updated = [...cart];
    updated[existingIndex].quantity = newQty;
    updated[existingIndex].total = newQty * updated[existingIndex].unitPrice;
    setCart(updated);
  };

  const handleRemoveFromCart = (lineKey: string) => {
    setCart(cart.filter(item => getCartLineKey(item) !== lineKey));
  };

  const handleBarcodeScan = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && barcodeScanInput.trim()) {
      const match = products.find(p => p.barcode === barcodeScanInput.trim() || p.sku.toLowerCase() === barcodeScanInput.trim().toLowerCase());
      if (match) {
        handleAddToCart(match);
        setBarcodeScanInput('');
      } else {
        showNotice('Barcode Not Found', `No product found with barcode/SKU: ${barcodeScanInput}`, 'info');
      }
    }
  };

  const handleSwitchBillingMode = (nextMode: 'gst' | 'non_gst') => {
    if (nextMode === billingMode) return;
    if (cart.length > 0) {
      setConfirmDialog({
        isOpen: true,
        title: `Switch to ${nextMode === 'non_gst' ? 'Without GST Billing' : 'GST Billing'}?`,
        message: 'You currently have items in the billing cart. Switching billing mode will clear the current cart so GST and Without-GST bills stay separate.',
        confirmText: 'Clear Cart & Switch',
        variant: 'warning',
        isAlertOnly: false,
        onConfirm: () => {
          setCart([]);
          setSelectedCategory('ALL');
          setBillingMode(nextMode);
          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        },
      });
      return;
    }
    setSelectedCategory('ALL');
    setBillingMode(nextMode);
  };

  const cartSubtotal = cart.reduce((sum, item) => sum + item.total, 0);

  const modeScopedProducts = showAllCatalogInMode
    ? products
    : products.filter(p => (billingMode === 'non_gst' ? Boolean(p.isNonGst) : !p.isNonGst));

  const categories = ['ALL', ...Array.from(new Set(modeScopedProducts.map(p => p.category)))];

  const filteredProducts = modeScopedProducts.filter(p => {
    const matchesCategory = selectedCategory === 'ALL' || p.category === selectedCategory;
    const matchesSearch = 
      p.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchFilter.toLowerCase()) ||
      (p.barcode && p.barcode.includes(searchFilter));
    return matchesCategory && matchesSearch;
  });

  const filteredSalesHistory = salesHistory
    .filter(s => {
      if (historyFilter === 'GST' && s.isNonGst) return false;
      if (historyFilter === 'NON_GST' && !s.isNonGst) return false;
      if (historySearch.trim()) {
        const q = historySearch.trim().toLowerCase();
        const matchInv = s.invoiceNumber.toLowerCase().includes(q);
        const matchCust = s.customerName.toLowerCase().includes(q);
        const matchPhone = s.customerPhone ? s.customerPhone.toLowerCase().includes(q) : false;
        if (!matchInv && !matchCust && !matchPhone) return false;
      }
      return true;
    })
    .sort((a, b) => {
      switch (historySortBy) {
        case 'date_asc':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'inv_desc':
          return b.invoiceNumber.localeCompare(a.invoiceNumber, undefined, { numeric: true, sensitivity: 'base' });
        case 'inv_asc':
          return a.invoiceNumber.localeCompare(b.invoiceNumber, undefined, { numeric: true, sensitivity: 'base' });
        case 'amount_desc':
          return (b.grandTotal || 0) - (a.grandTotal || 0);
        case 'amount_asc':
          return (a.grandTotal || 0) - (b.grandTotal || 0);
        case 'customer_asc':
          return (a.customerName || '').localeCompare(b.customerName || '');
        case 'date_desc':
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

  const historyColumns: TableColumn<Sale>[] = [
    {
      header: 'Invoice #',
      accessor: (s) => (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontWeight: 800, color: s.isNonGst ? '#92400E' : 'var(--color-primary-800)' }}>
              {s.invoiceNumber}
            </span>
            <Badge variant={s.isNonGst ? 'warning' : 'success'} size="sm">
              {s.isNonGst ? 'Without GST' : 'GST'}
            </Badge>
          </div>
          <span style={{ fontSize: '11px', color: 'var(--color-neutral-500)', display: 'block', marginTop: '2px' }}>
            {new Date(s.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
          </span>
        </div>
      ),
    },
    {
      header: 'Customer',
      accessor: (s) => (
        <div>
          <div style={{ fontWeight: 700 }}>{s.customerName}</div>
          {s.customerPhone && <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)' }}>{s.customerPhone}</div>}
        </div>
      ),
    },
    {
      header: 'Items Billed',
      accessor: (s) => {
        const hasReturns = s.items.some(i => (i.returnedQuantity || 0) > 0) || (s.returnedAmount || 0) > 0;
        const allReturned = s.items.length > 0 && s.items.every(i => i.quantity <= 0);
        return (
          <div>
            <span style={{ fontSize: '12px', color: 'var(--color-neutral-700)' }}>
              {s.items.length} items ({s.items.reduce((sum, i) => sum + i.quantity, 0)} units)
            </span>
            {hasReturns && (
              <div style={{ marginTop: '3px' }}>
                <Badge variant="danger" size="sm">
                  {allReturned ? 'All Returned' : 'Return Deducted'}
                </Badge>
              </div>
            )}
          </div>
        );
      },
    },
    {
      header: 'Payment Mode',
      accessor: (s) => (
        <div>
          <Badge variant="secondary">{s.paymentMethod}</Badge>
          {s.paymentMethod === 'Split (Cash + UPI)' && (
            <div style={{ fontSize: '10px', color: 'var(--color-neutral-600)', marginTop: '2px' }}>
              Cash: ₹{(s.cashAmount || 0).toLocaleString('en-IN')} | UPI: ₹{(s.upiAmount || 0).toLocaleString('en-IN')}
            </div>
          )}
        </div>
      ),
      align: 'center',
    },
    {
      header: 'Amount / Balance',
      accessor: (s) => {
        const paid = s.paidAmount !== undefined ? s.paidAmount : (s.paymentStatus === 'Pending' ? 0 : s.grandTotal);
        const pending = s.pendingAmount !== undefined ? s.pendingAmount : Math.max(0, s.grandTotal - paid);
        return (
          <div style={{ textAlign: 'right' }}>
            <span style={{ fontWeight: 800, fontSize: '14px', color: 'var(--color-neutral-900)' }}>
              ₹{s.grandTotal.toLocaleString('en-IN')}
            </span>
            {pending > 0 ? (
              <div style={{ fontSize: '11px', color: 'var(--color-danger)', fontWeight: 700 }}>
                Pending: ₹{pending.toLocaleString('en-IN')}
              </div>
            ) : (
              <div style={{ fontSize: '11px', color: 'var(--color-success)', fontWeight: 600 }}>
                Paid: ₹{paid.toLocaleString('en-IN')}
              </div>
            )}
          </div>
        );
      },
      align: 'right',
    },
    {
      header: 'Status',
      accessor: (s) => {
        const st = s.paymentStatus || 'Paid';
        return (
          <Badge variant={st === 'Paid' ? 'success' : st === 'Partial' ? 'warning' : 'danger'}>
            {st === 'Paid' ? 'Paid' : st === 'Partial' ? 'Partial' : 'Pending'}
          </Badge>
        );
      },
      align: 'center',
    },
    {
      header: 'Actions',
      accessor: (s) => (
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            size="sm"
            icon={<Printer size={13} />}
            onClick={() => setSaleForPrint(s)}
          >
            Invoice
          </Button>
          {s.items.some(i => i.quantity > 0) && (
            <Button
              variant="secondary"
              size="sm"
              icon={<RotateCcw size={13} />}
              onClick={() => setSaleForReturn(s)}
              title="Return Product (Add Stock Back & Minus From Bill)"
            >
              Return
            </Button>
          )}
          {isAdmin && (
            <Button
              variant="secondary"
              size="sm"
              icon={<Edit3 size={13} />}
              onClick={() => setSaleForEdit(s)}
              title="Edit Invoice Details"
            >
              Edit
            </Button>
          )}
          {isAdmin && (
            <Button
              variant="danger"
              size="sm"
              icon={<Trash2 size={13} />}
              onClick={() => handleDeleteSale(s)}
              title="Delete Invoice & Restore Inventory"
            >
              Delete
            </Button>
          )}
        </div>
      ),
      align: 'right',
    },
  ];

  // Pending & Partial Payments Calculations
  const pendingInvoices = salesHistory.filter(s => {
    const paid = s.paidAmount !== undefined ? s.paidAmount : (s.paymentStatus === 'Pending' ? 0 : s.grandTotal);
    const pending = s.pendingAmount !== undefined ? s.pendingAmount : Math.max(0, s.grandTotal - paid);
    return s.paymentStatus === 'Pending' || s.paymentStatus === 'Partial' || pending > 0;
  });

  const partialInvoicesCount = pendingInvoices.filter(s => {
    const paid = s.paidAmount !== undefined ? s.paidAmount : (s.paymentStatus === 'Pending' ? 0 : s.grandTotal);
    const pending = s.pendingAmount !== undefined ? s.pendingAmount : Math.max(0, s.grandTotal - paid);
    return s.paymentStatus === 'Partial' || (paid > 0 && pending > 0);
  }).length;

  const fullyPendingCount = pendingInvoices.length - partialInvoicesCount;

  const totalPendingDueAmount = pendingInvoices.reduce((sum, s) => {
    const paid = s.paidAmount !== undefined ? s.paidAmount : (s.paymentStatus === 'Pending' ? 0 : s.grandTotal);
    const pending = s.pendingAmount !== undefined ? s.pendingAmount : Math.max(0, s.grandTotal - paid);
    return sum + pending;
  }, 0);

  const uniqueCustomersCount = new Set(
    pendingInvoices.map(s => s.customerId || s.customerPhone || s.customerName)
  ).size;

  const filteredPendingInvoices = pendingInvoices
    .filter(s => {
      const paid = s.paidAmount !== undefined ? s.paidAmount : (s.paymentStatus === 'Pending' ? 0 : s.grandTotal);
      const pending = s.pendingAmount !== undefined ? s.pendingAmount : Math.max(0, s.grandTotal - paid);
      const isPartial = s.paymentStatus === 'Partial' || (paid > 0 && pending > 0);

      if (pendingFilter === 'PARTIAL' && !isPartial) return false;
      if (pendingFilter === 'PENDING' && isPartial) return false;

      if (pendingSearch.trim()) {
        const q = pendingSearch.toLowerCase();
        const matchInv = s.invoiceNumber.toLowerCase().includes(q);
        const matchName = s.customerName.toLowerCase().includes(q);
        const matchPhone = s.customerPhone ? s.customerPhone.toLowerCase().includes(q) : false;
        return matchInv || matchName || matchPhone;
      }
      return true;
    })
    .sort((a, b) => {
      const getPending = (s: Sale) => {
        const paid = s.paidAmount !== undefined ? s.paidAmount : (s.paymentStatus === 'Pending' ? 0 : s.grandTotal);
        return s.pendingAmount !== undefined ? s.pendingAmount : Math.max(0, s.grandTotal - paid);
      };
      switch (pendingSortBy) {
        case 'date_asc':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'due_desc':
          return getPending(b) - getPending(a);
        case 'due_asc':
          return getPending(a) - getPending(b);
        case 'inv_desc':
          return b.invoiceNumber.localeCompare(a.invoiceNumber, undefined, { numeric: true, sensitivity: 'base' });
        case 'inv_asc':
          return a.invoiceNumber.localeCompare(b.invoiceNumber, undefined, { numeric: true, sensitivity: 'base' });
        case 'customer_asc':
          return (a.customerName || '').localeCompare(b.customerName || '');
        case 'date_desc':
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

  const pendingColumns: TableColumn<Sale>[] = [
    {
      header: 'Invoice # & Date',
      accessor: (s) => (
        <div>
          <div style={{ fontWeight: 800, fontSize: '13px', color: 'var(--color-primary-800)' }}>
            {s.invoiceNumber}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)', marginTop: '2px' }}>
            {new Date(s.createdAt).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </div>
        </div>
      ),
    },
    {
      header: 'Customer Details',
      accessor: (s) => {
        const cust = customers.find(c => c.id === s.customerId || (s.customerPhone && c.phone === s.customerPhone));
        return (
          <div>
            <div
              style={{
                fontWeight: 700,
                fontSize: '13px',
                color: cust ? 'var(--color-primary-800)' : 'var(--color-neutral-900)',
                cursor: cust ? 'pointer' : 'default',
                textDecoration: cust ? 'underline' : 'none',
              }}
              onClick={() => {
                if (cust) setCustomerForDetails(cust);
              }}
              title={cust ? "Click to view full customer history" : undefined}
            >
              {s.customerName}
            </div>
            {s.customerPhone && (
              <div style={{ fontSize: '11px', color: 'var(--color-neutral-600)', marginTop: '1px' }}>
                📞 {s.customerPhone}
              </div>
            )}
            {s.customerGstin && (
              <div style={{ fontSize: '10px', color: 'var(--color-neutral-500)', marginTop: '1px' }}>
                GSTIN: {s.customerGstin}
              </div>
            )}
            {s.customerAddress && (
              <div style={{ fontSize: '10px', color: 'var(--color-neutral-400)', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                📍 {s.customerAddress}
              </div>
            )}
          </div>
        );
      },
    },
    {
      header: 'Billed Items',
      accessor: (s) => (
        <div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-neutral-800)' }}>
            {s.items.length} items ({s.items.reduce((sum, i) => sum + i.quantity, 0)} units)
          </div>
          <div 
            style={{ fontSize: '11px', color: 'var(--color-neutral-500)', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '2px' }} 
            title={s.items.map(i => `${i.productName} (x${i.quantity})`).join(', ')}
          >
            {s.items.map(i => i.productName).join(', ')}
          </div>
        </div>
      ),
    },
    {
      header: 'Total & Paid',
      accessor: (s) => {
        const paid = s.paidAmount !== undefined ? s.paidAmount : (s.paymentStatus === 'Pending' ? 0 : s.grandTotal);
        return (
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-900)' }}>
              ₹{s.grandTotal.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--color-neutral-600)' }}>
              Paid: ₹{paid.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: '10px', color: 'var(--color-neutral-500)' }}>
              via {s.paymentMethod}
            </div>
          </div>
        );
      },
      align: 'right',
    },
    {
      header: 'Pending Due Balance',
      accessor: (s) => {
        const paid = s.paidAmount !== undefined ? s.paidAmount : (s.paymentStatus === 'Pending' ? 0 : s.grandTotal);
        const pending = s.pendingAmount !== undefined ? s.pendingAmount : Math.max(0, s.grandTotal - paid);
        return (
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '15px', fontWeight: 900, color: '#DC2626' }}>
              ₹{pending.toLocaleString('en-IN')}
            </div>
          </div>
        );
      },
      align: 'right',
    },
    {
      header: 'Payment Status',
      accessor: (s) => {
        const paid = s.paidAmount !== undefined ? s.paidAmount : (s.paymentStatus === 'Pending' ? 0 : s.grandTotal);
        const pending = s.pendingAmount !== undefined ? s.pendingAmount : Math.max(0, s.grandTotal - paid);
        const isPartial = s.paymentStatus === 'Partial' || (paid > 0 && pending > 0);
        return (
          <Badge variant={isPartial ? 'warning' : 'danger'}>
            {isPartial ? 'Partial (Half Paid)' : 'Fully Pending'}
          </Badge>
        );
      },
      align: 'center',
    },
    {
      header: 'Actions',
      accessor: (s) => (
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px' }}>
          <Button
            variant="primary"
            size="sm"
            icon={<IndianRupee size={13} />}
            onClick={() => setSaleForReceivePayment(s)}
            title="Receive Payment against this bill"
          >
            Collect
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<MessageCircle size={13} />}
            onClick={() => setSaleForWhatsApp(s)}
            title="Send Pending Payment Reminder on WhatsApp"
          >
            WhatsApp
          </Button>
          <Button
            variant="outlined"
            size="sm"
            icon={<Printer size={13} />}
            onClick={() => setSaleForPrint(s)}
            title="Print Invoice"
          >
            Invoice
          </Button>
          {isAdmin && (
            <Button
              variant="secondary"
              size="sm"
              icon={<Edit3 size={13} />}
              onClick={() => setSaleForEdit(s)}
              title="Edit Invoice Details"
            >
              Edit
            </Button>
          )}
        </div>
      ),
      align: 'right',
    },
  ];

  const handleDeleteSale = (sale: Sale) => {
    setSaleToDelete(sale);
  };

  return (
    <>
      <Header
        title={activeTab === 'pos' ? 'Billing & Sales (POS)' : 'Bills & Invoices Created'}
        subtitle={
          activeTab === 'pos'
            ? 'Fast showroom billing, barcode checkout, and instant GST invoice printing'
            : 'View created invoices, print bills, WhatsApp receipts & track pending dues'
        }
        quickActionLabel={
          activeTab === 'pos'
            ? 'Pending Dues & Khata'
            : typeof window !== 'undefined' && window.innerWidth <= 960
            ? activeTab === 'pending'
              ? 'All Created Bills'
              : 'Pending Dues'
            : 'Back to POS'
        }
        onQuickAction={() => {
          if (typeof window !== 'undefined' && window.innerWidth <= 960) {
            setActiveTab(activeTab === 'pending' ? 'history' : 'pending');
          } else {
            setActiveTab(activeTab === 'pos' ? 'pending' : 'pos');
          }
        }}
      />

      {/* Mode Switcher Tabs */}
      <div style={{
        padding: '16px 28px 0 28px',
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '10px',
      }}>
        <button
          className="mobile-hide-nav"
          onClick={() => setActiveTab('pos')}
          style={{
            padding: '8px 20px',
            borderRadius: '9999px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            backgroundColor: activeTab === 'pos' ? 'var(--color-primary-800)' : '#FFFFFF',
            color: activeTab === 'pos' ? '#FFFFFF' : 'var(--color-neutral-700)',
            boxShadow: activeTab === 'pos' ? '0 2px 8px rgba(6, 77, 61, 0.25)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all var(--transition-fast)',
          }}
        >
          <ShoppingCart size={15} color={activeTab === 'pos' ? '#FFFFFF' : 'var(--color-neutral-600)'} />
          <span>Point of Sale (Active Cart: {cart.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('history')}
          style={{
            padding: '8px 20px',
            borderRadius: '9999px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            backgroundColor: activeTab === 'history' ? 'var(--color-primary-800)' : '#FFFFFF',
            color: activeTab === 'history' ? '#FFFFFF' : 'var(--color-neutral-700)',
            boxShadow: activeTab === 'history' ? '0 2px 8px rgba(6, 77, 61, 0.25)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all var(--transition-fast)',
          }}
        >
          <History size={15} color={activeTab === 'history' ? '#FFFFFF' : 'var(--color-neutral-600)'} />
          <span>Sales Invoices History ({salesHistory.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('pending')}
          style={{
            padding: '8px 20px',
            borderRadius: '9999px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            backgroundColor: activeTab === 'pending' ? '#DC2626' : '#FFFFFF',
            color: activeTab === 'pending' ? '#FFFFFF' : 'var(--color-neutral-700)',
            boxShadow: activeTab === 'pending' ? '0 2px 8px rgba(220, 38, 38, 0.25)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all var(--transition-fast)',
          }}
        >
          <AlertCircle size={15} color={activeTab === 'pending' ? '#FFFFFF' : '#DC2626'} />
          <span>Pending & Partial Dues ({pendingInvoices.length})</span>
          {pendingInvoices.length > 0 && (
            <span style={{
              backgroundColor: activeTab === 'pending' ? 'rgba(255,255,255,0.25)' : '#FEE2E2',
              color: activeTab === 'pending' ? '#FFFFFF' : '#DC2626',
              padding: '2px 8px',
              borderRadius: '9999px',
              fontSize: '11px',
              fontWeight: 800,
            }}>
              ₹{totalPendingDueAmount.toLocaleString('en-IN')}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'pos' ? (
        /* POS 2-Column Layout */
        <div
          className="mobile-hide-nav responsive-builder-grid"
          style={{
            padding: '20px 28px',
            display: 'grid',
            gridTemplateColumns: '1fr 400px',
            gap: '24px',
            flex: 1,
            overflow: 'hidden',
            height: 'calc(100vh - 160px)',
          }}
        >
          {/* Left Column: Product Selection Grid */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', overflow: 'hidden' }}>
            {/* Separate Billing Mode Selector (GST vs Without GST) */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 14px',
              borderRadius: 'var(--radius-lg)',
              backgroundColor: billingMode === 'non_gst' ? '#FFFBEB' : '#ECFDF5',
              border: `1.5px solid ${billingMode === 'non_gst' ? '#FCD34D' : '#86EFAC'}`,
              flexWrap: 'wrap',
              gap: '10px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => handleSwitchBillingMode('gst')}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '9999px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '12px',
                    fontWeight: 800,
                    backgroundColor: billingMode === 'gst' ? '#064D3D' : '#FFFFFF',
                    color: billingMode === 'gst' ? '#FFFFFF' : '#334155',
                    boxShadow: billingMode === 'gst' ? '0 2px 6px rgba(6,77,61,0.2)' : 'none',
                  }}
                >
                  GST Billing (Tax Invoice)
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchBillingMode('non_gst')}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '9999px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '12px',
                    fontWeight: 800,
                    backgroundColor: billingMode === 'non_gst' ? '#D97706' : '#FFFFFF',
                    color: billingMode === 'non_gst' ? '#FFFFFF' : '#334155',
                    boxShadow: billingMode === 'non_gst' ? '0 2px 6px rgba(217,119,6,0.25)' : 'none',
                  }}
                >
                  Without GST Billing (Separate)
                </button>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', fontWeight: 600, color: '#475569', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={showAllCatalogInMode}
                  onChange={(e) => setShowAllCatalogInMode(e.target.checked)}
                  style={{ accentColor: '#064D3D' }}
                />
                Show both GST & Non-GST items
              </label>
            </div>

            {/* Top Bar: Barcode scan + Search */}
            <div style={{ display: 'flex', gap: '12px' }}>
              <div style={{ flex: 1 }}>
                <Input
                  placeholder="Search item name or SKU..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  icon={<Search size={16} />}
                />
              </div>
              <div style={{ width: '240px' }}>
                <Input
                  placeholder="Scan Barcode (Enter)"
                  value={barcodeScanInput}
                  onChange={(e) => setBarcodeScanInput(e.target.value)}
                  onKeyDown={handleBarcodeScan}
                  icon={<Barcode size={16} />}
                />
              </div>
            </div>

            {/* Category Chips */}
            <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '9999px',
                    border: '1px solid var(--color-neutral-300)',
                    backgroundColor: selectedCategory === cat ? 'var(--color-primary-800)' : '#FFFFFF',
                    color: selectedCategory === cat ? '#FFFFFF' : 'var(--color-neutral-700)',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {cat === 'ALL' ? 'All Fixtures' : cat}
                </button>
              ))}
            </div>

            {/* Products Card Grid */}
            <div style={{
              flex: 1,
              overflowY: 'auto',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
              alignContent: 'start',
              gap: '14px',
              paddingRight: '6px',
            }}>
              {filteredProducts.map((p) => {
                const isOutOfStock = p.stockQuantity <= 0;
                return (
                  <div
                    key={p.id}
                    onClick={() => !isOutOfStock && handleAddToCart(p)}
                    style={{
                      padding: '14px',
                      backgroundColor: '#FFFFFF',
                      borderRadius: 'var(--radius-lg)',
                      border: '1px solid var(--color-neutral-300)',
                      cursor: isOutOfStock ? 'not-allowed' : 'pointer',
                      opacity: isOutOfStock ? 0.6 : 1,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      minHeight: '240px',
                      boxSizing: 'border-box',
                      transition: 'transform 0.12s ease, box-shadow 0.12s ease, border-color 0.12s ease',
                    }}
                    onMouseEnter={(e) => {
                      if (!isOutOfStock) {
                        e.currentTarget.style.transform = 'translateY(-2px)';
                        e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                        e.currentTarget.style.borderColor = 'var(--color-primary-300)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isOutOfStock) {
                        e.currentTarget.style.transform = 'none';
                        e.currentTarget.style.boxShadow = 'none';
                        e.currentTarget.style.borderColor = 'var(--color-neutral-300)';
                      }
                    }}
                  >
                    <div>
                      <div style={{
                        position: 'relative',
                        width: '100%',
                        height: '110px',
                        borderRadius: 'var(--radius-md)',
                        overflow: 'hidden',
                        marginBottom: '10px',
                        backgroundColor: 'var(--color-neutral-200)',
                      }}>
                        {p.imageUrl ? (
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : null}
                        <span style={{
                          position: 'absolute',
                          top: '6px',
                          left: '6px',
                          fontSize: '10px',
                          fontWeight: 700,
                          backgroundColor: 'rgba(255, 255, 255, 0.92)',
                          color: 'var(--color-neutral-800)',
                          padding: '2px 7px',
                          borderRadius: '4px',
                          backdropFilter: 'blur(4px)',
                        }}>
                          {p.category}
                        </span>
                      </div>

                      <h4 style={{
                        fontSize: '13px',
                        fontWeight: 700,
                        color: 'var(--color-neutral-900)',
                        lineHeight: '1.3',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        height: '34px',
                      }}>
                        {p.name}
                      </h4>
                      <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)', marginTop: '2px' }}>
                        {p.sku}
                      </div>
                    </div>

                    <div style={{
                      marginTop: '8px',
                      paddingTop: '8px',
                      borderTop: '1px solid var(--color-neutral-200)',
                    }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}>
                        <span style={{ fontSize: '14.5px', fontWeight: 800, color: 'var(--color-primary-800)' }}>
                          {formatSellingPriceDisplay(p)}
                        </span>
                        <span style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          color: isOutOfStock ? 'var(--color-danger)' : p.stockQuantity <= p.minStockLevel ? 'var(--color-warning)' : 'var(--color-neutral-600)',
                        }}>
                          {p.stockQuantity} {p.unit}
                        </span>
                      </div>
                      <PriceLotsBadge product={p} compact />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Checkout Cart */}
          <div style={{
            backgroundColor: '#FFFFFF',
            borderRadius: 'var(--radius-xl)',
            border: '1px solid var(--color-neutral-300)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}>
            {/* Cart Header */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--color-neutral-300)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShoppingCart size={18} color="var(--color-primary-800)" />
                <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--color-neutral-900)' }}>
                  {billingMode === 'non_gst' ? 'Without-GST Bill Cart' : 'GST Bill Cart'}
                </h3>
              </div>
              {cart.length > 0 && (
                <button
                  onClick={() => setCart([])}
                  style={{ border: 'none', background: 'none', color: 'var(--color-danger)', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Clear All
                </button>
              )}
            </div>

            {/* Cart Items List */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '14px' }}>
              {cart.length === 0 ? (
                <div style={{ padding: '60px 16px', textAlign: 'center', color: 'var(--color-neutral-500)' }}>
                  <ShoppingCart size={32} color="var(--color-neutral-400)" style={{ margin: '0 auto 8px auto' }} />
                  <p style={{ fontSize: '13px', fontWeight: 600 }}>Cart is currently empty</p>
                  <p style={{ fontSize: '11px', marginTop: '2px' }}>Click items on the left or scan barcode to add to bill</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {cart.map((item) => {
                    const lineKey = getCartLineKey(item);
                    return (
                    <div
                      key={lineKey}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        backgroundColor: 'var(--color-neutral-200)',
                        border: '1px solid var(--color-neutral-300)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-neutral-900)' }}>
                            {item.productName}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)' }}>
                            ₹{item.unitPrice} / {item.unit}
                          </div>
                        </div>
                        <button
                          onClick={() => handleRemoveFromCart(lineKey)}
                          style={{ border: 'none', background: 'none', color: 'var(--color-danger)', cursor: 'pointer', padding: '2px' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            onClick={() => handleUpdateQuantity(lineKey, -1)}
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '50%',
                              border: '1px solid var(--color-neutral-300)',
                              backgroundColor: '#FFFFFF',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Minus size={12} />
                          </button>
                          <span style={{ fontSize: '13px', fontWeight: 700, minWidth: '24px', textAlign: 'center' }}>
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => handleUpdateQuantity(lineKey, 1)}
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '50%',
                              border: '1px solid var(--color-neutral-300)',
                              backgroundColor: '#FFFFFF',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Plus size={12} />
                          </button>
                        </div>

                        <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--color-primary-800)' }}>
                          ₹{item.total.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  );
                  })}
                </div>
              )}
            </div>

            {/* Cart Footer */}
            <div style={{
              padding: '16px 20px',
              borderTop: '1px solid var(--color-neutral-300)',
              backgroundColor: 'var(--color-neutral-100)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--color-neutral-600)' }}>
                <span>Subtotal ({cart.length} items):</span>
                <span style={{ fontWeight: 700, color: 'var(--color-neutral-900)' }}>
                  ₹{cartSubtotal.toLocaleString('en-IN')}
                </span>
              </div>

              <Button
                variant="tertiary"
                size="lg"
                disabled={cart.length === 0}
                icon={<Receipt size={17} />}
                onClick={() => setIsCheckoutModalOpen(true)}
                style={{ width: '100%', fontWeight: 800 }}
              >
                {billingMode === 'non_gst' ? 'Checkout Without-GST Bill' : 'Checkout & Print GST Bill'}
              </Button>
            </div>
          </div>
        </div>
      ) : activeTab === 'history' ? (
        /* Sales Invoices History View */
        <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: `All Bills (${salesHistory.length})` },
                { id: 'GST', label: `GST Invoices (${salesHistory.filter(s => !s.isNonGst).length})` },
                { id: 'NON_GST', label: `Without GST Bills (${salesHistory.filter(s => s.isNonGst).length})` },
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHistoryFilter(f.id as 'ALL' | 'GST' | 'NON_GST')}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '9999px',
                    border: '1px solid',
                    borderColor: historyFilter === f.id ? 'var(--color-primary-800)' : 'var(--color-neutral-300)',
                    backgroundColor: historyFilter === f.id ? 'var(--color-primary-800)' : '#FFFFFF',
                    color: historyFilter === f.id ? '#FFFFFF' : 'var(--color-neutral-700)',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ width: '230px' }}>
                <Input
                  placeholder="Search invoice # or customer..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  icon={<Search size={14} color="var(--color-neutral-400)" />}
                />
              </div>

              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#FFFFFF',
                border: '1px solid var(--color-neutral-300)',
                borderRadius: '9999px',
                padding: '6px 12px',
              }}>
                <ArrowUpDown size={14} color="var(--color-primary-800)" />
                <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--color-neutral-600)' }}>Sort by:</span>
                <select
                  value={historySortBy}
                  onChange={(e) => setHistorySortBy(e.target.value as any)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: 'var(--color-neutral-900)',
                    outline: 'none',
                    cursor: 'pointer',
                  }}
                >
                  <option value="date_desc">Date: Newest First</option>
                  <option value="date_asc">Date: Oldest First</option>
                  <option value="inv_desc">Invoice ID: High → Low</option>
                  <option value="inv_asc">Invoice ID: Low → High</option>
                  <option value="amount_desc">Amount: High → Low</option>
                  <option value="amount_asc">Amount: Low → High</option>
                  <option value="customer_asc">Customer: A → Z</option>
                </select>
              </div>

              {isAdmin && salesHistory.length > 0 && (
                <Button
                  variant="outlined"
                  size="sm"
                  icon={<Trash2 size={13} color="#DC2626" />}
                  onClick={() => setBatchClearSalesOpen(true)}
                  style={{ borderColor: 'rgba(239, 68, 68, 0.4)', color: '#DC2626', fontWeight: 700 }}
                >
                  Clear Complete Sales History ({salesHistory.length} Invoices)
                </Button>
              )}
            </div>
          </div>

          <Table
            columns={historyColumns}
            data={filteredSalesHistory}
            keyExtractor={(s) => s.id}
            emptyMessage="No completed invoices found."
          />
        </div>
      ) : (
        /* Pending & Partial Dues (Khata Tracker) View */
        <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Top KPI Cards */}
          <div
            className="kpi-cards-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
              gap: '16px',
            }}
          >
            {/* Total Balance Due Card */}
            <div style={{
              background: 'linear-gradient(135deg, #FEF2F2 0%, #FFFFFF 100%)',
              border: '1px solid #FECACA',
              borderRadius: 'var(--radius-lg)',
              padding: '18px 20px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '14px',
              boxShadow: '0 2px 4px rgba(239, 68, 68, 0.05)',
            }}>
              <div style={{
                backgroundColor: '#FEE2E2',
                color: '#DC2626',
                padding: '10px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <IndianRupee size={22} />
              </div>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#991B1B' }}>
                  Total Dues Outstanding
                </div>
                <div style={{ fontSize: '24px', fontWeight: 900, color: '#DC2626', marginTop: '2px' }}>
                  ₹{totalPendingDueAmount.toLocaleString('en-IN')}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--color-neutral-600)', marginTop: '2px' }}>
                  Across {pendingInvoices.length} pending / partial bills
                </div>
              </div>
            </div>

            {/* Half / Partial Payments Card */}
            <div style={{
              background: 'linear-gradient(135deg, #FFFBEB 0%, #FFFFFF 100%)',
              border: '1px solid #FDE68A',
              borderRadius: 'var(--radius-lg)',
              padding: '18px 20px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '14px',
              boxShadow: '0 2px 4px rgba(245, 158, 11, 0.05)',
            }}>
              <div style={{
                backgroundColor: '#FEF3C7',
                color: '#D97706',
                padding: '10px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <Clock size={22} />
              </div>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#B45309' }}>
                  Half / Partial Payments
                </div>
                <div style={{ fontSize: '24px', fontWeight: 900, color: '#D97706', marginTop: '2px' }}>
                  {partialInvoicesCount} <span style={{ fontSize: '14px', fontWeight: 600 }}>Invoices</span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--color-neutral-600)', marginTop: '2px' }}>
                  Deposit paid, remaining due
                </div>
              </div>
            </div>

            {/* Fully Pending Card */}
            <div style={{
              background: 'linear-gradient(135deg, #FFF1F2 0%, #FFFFFF 100%)',
              border: '1px solid #FECDD3',
              borderRadius: 'var(--radius-lg)',
              padding: '18px 20px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '14px',
              boxShadow: '0 2px 4px rgba(225, 29, 72, 0.05)',
            }}>
              <div style={{
                backgroundColor: '#FFE4E6',
                color: '#E11D48',
                padding: '10px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <AlertCircle size={22} />
              </div>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#9F1239' }}>
                  Fully Unpaid (Pending)
                </div>
                <div style={{ fontSize: '24px', fontWeight: 900, color: '#E11D48', marginTop: '2px' }}>
                  {fullyPendingCount} <span style={{ fontSize: '14px', fontWeight: 600 }}>Invoices</span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--color-neutral-600)', marginTop: '2px' }}>
                  Zero payment collected on billing
                </div>
              </div>
            </div>

            {/* Customers with dues */}
            <div style={{
              background: '#FFFFFF',
              border: '1px solid var(--color-neutral-200)',
              borderRadius: 'var(--radius-lg)',
              padding: '18px 20px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '14px',
              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.03)',
            }}>
              <div style={{
                backgroundColor: 'var(--color-primary-50)',
                color: 'var(--color-primary-800)',
                padding: '10px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <User size={22} />
              </div>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-neutral-600)' }}>
                  Customers in Khata
                </div>
                <div style={{ fontSize: '24px', fontWeight: 900, color: 'var(--color-neutral-900)', marginTop: '2px' }}>
                  {uniqueCustomersCount} <span style={{ fontSize: '14px', fontWeight: 600 }}>People</span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--color-neutral-600)', marginTop: '2px' }}>
                  Click customer to view history ledger
                </div>
              </div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '16px',
            backgroundColor: '#FFFFFF',
            padding: '14px 18px',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--color-neutral-200)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setPendingFilter('ALL')}
                style={{
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-full)',
                  border: '1px solid',
                  borderColor: pendingFilter === 'ALL' ? '#DC2626' : 'var(--color-neutral-300)',
                  backgroundColor: pendingFilter === 'ALL' ? '#DC2626' : '#FFFFFF',
                  color: pendingFilter === 'ALL' ? '#FFFFFF' : 'var(--color-neutral-700)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                All Dues ({pendingInvoices.length})
              </button>
              <button
                type="button"
                onClick={() => setPendingFilter('PARTIAL')}
                style={{
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-full)',
                  border: '1px solid',
                  borderColor: pendingFilter === 'PARTIAL' ? '#D97706' : 'var(--color-neutral-300)',
                  backgroundColor: pendingFilter === 'PARTIAL' ? '#D97706' : '#FFFFFF',
                  color: pendingFilter === 'PARTIAL' ? '#FFFFFF' : 'var(--color-neutral-700)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                Half / Partial Payments ({partialInvoicesCount})
              </button>
              <button
                type="button"
                onClick={() => setPendingFilter('PENDING')}
                style={{
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-full)',
                  border: '1px solid',
                  borderColor: pendingFilter === 'PENDING' ? '#E11D48' : 'var(--color-neutral-300)',
                  backgroundColor: pendingFilter === 'PENDING' ? '#E11D48' : '#FFFFFF',
                  color: pendingFilter === 'PENDING' ? '#FFFFFF' : 'var(--color-neutral-700)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                Fully Pending ({fullyPendingCount})
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#FFFFFF',
                border: '1px solid var(--color-neutral-300)',
                borderRadius: '9999px',
                padding: '6px 12px',
              }}>
                <ArrowUpDown size={14} color="var(--color-primary-800)" />
                <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--color-neutral-600)' }}>Sort by:</span>
                <select
                  value={pendingSortBy}
                  onChange={(e) => setPendingSortBy(e.target.value as any)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: 'var(--color-neutral-900)',
                    outline: 'none',
                    cursor: 'pointer',
                  }}
                >
                  <option value="date_desc">Date: Newest First</option>
                  <option value="date_asc">Date: Oldest First</option>
                  <option value="due_desc">Pending Due: High → Low</option>
                  <option value="due_asc">Pending Due: Low → High</option>
                  <option value="inv_desc">Invoice ID: High → Low</option>
                  <option value="inv_asc">Invoice ID: Low → High</option>
                  <option value="customer_asc">Customer: A → Z</option>
                </select>
              </div>

              <div style={{ width: '280px' }}>
                <Input
                  placeholder="Search customer, phone, or bill #..."
                  value={pendingSearch}
                  onChange={(e) => setPendingSearch(e.target.value)}
                  icon={<Search size={15} color="var(--color-neutral-400)" />}
                />
              </div>
            </div>
          </div>

          {/* Pending Invoices Table */}
          <Table
            columns={pendingColumns}
            data={filteredPendingInvoices}
            keyExtractor={(s) => s.id}
            emptyMessage={pendingSearch ? "No dues matched your search." : "No pending or partial payments found! All bills are settled."}
          />
        </div>
      )}

      {/* Modals */}
      <SaleCheckoutModal
        isOpen={isCheckoutModalOpen}
        onClose={() => setIsCheckoutModalOpen(false)}
        cartItems={cart}
        customers={customers}
        isNonGstBilling={billingMode === 'non_gst'}
        initialCustomer={checkoutInitialCustomer}
        onSaleCompleted={(completedSale) => {
          setCart([]);
          setCheckoutInitialCustomer(null);
          loadData();
          setSaleForPrint(completedSale);
        }}
      />

      <InvoicePrintModal
        isOpen={!!saleForPrint}
        onClose={() => setSaleForPrint(null)}
        sale={saleForPrint}
        customers={customers}
        onReturnProcessed={(updatedSale) => {
          setSaleForPrint(updatedSale);
          loadData();
        }}
      />

      {/* Product Return Modal */}
      <InvoiceReturnModal
        isOpen={!!saleForReturn}
        onClose={() => setSaleForReturn(null)}
        sale={saleForReturn}
        onReturnProcessed={(updatedSale) => {
          setSaleForReturn(null);
          loadData();
          showNotice(
            'Product Return Recorded',
            `Returned stock added back to inventory and deducted from Invoice #${updatedSale.invoiceNumber}. Updated total: ₹${updatedSale.grandTotal.toLocaleString('en-IN')}.`,
            'info'
          );
        }}
      />

      {/* Edit Invoice Modal */}
      {saleForEdit && (
        <InvoiceEditModal
          isOpen={!!saleForEdit}
          onClose={() => setSaleForEdit(null)}
          sale={saleForEdit}
          customers={customers}
          products={products}
          onSaleUpdated={(updatedSale) => {
            setSaleForEdit(null);
            loadData();
            showNotice('Invoice Updated', `Invoice #${updatedSale.invoiceNumber} has been updated successfully. Inventory and customer balance synced!`, 'info');
          }}
        />
      )}

      {/* Receive / Collect Payment Modal */}
      {saleForReceivePayment && (
        <ReceivePaymentModal
          isOpen={!!saleForReceivePayment}
          onClose={() => setSaleForReceivePayment(null)}
          sale={saleForReceivePayment}
          onPaymentReceived={(updatedSale) => {
            setSaleForReceivePayment(null);
            loadData();
            showNotice('Payment Recorded', `Payment recorded successfully for invoice #${updatedSale.invoiceNumber}! Remaining balance: ₹${(updatedSale.pendingAmount || 0).toLocaleString('en-IN')}`, 'info');
          }}
        />
      )}

      {/* Customer Details Modal */}
      {customerForDetails && (
        <CustomerDetailsModal
          isOpen={!!customerForDetails}
          onClose={() => setCustomerForDetails(null)}
          customer={customerForDetails}
        />
      )}

      {/* Delete Single Invoice with Stock Choice */}
      {saleToDelete && (
        <DeleteRecordModal
          isOpen={!!saleToDelete}
          onClose={() => setSaleToDelete(null)}
          title={`Delete Invoice #${saleToDelete.invoiceNumber}`}
          subtitle={`Client: ${saleToDelete.customerName} • Total: ₹${saleToDelete.grandTotal.toLocaleString('en-IN')}`}
          recordType="sale"
          onConfirm={async (adjustStock) => {
            const id = saleToDelete.id;
            setSalesHistory(prev => prev.filter(s => s.id !== id));
            await dataService.deleteSale(id, adjustStock);
            await loadData();
          }}
        />
      )}

      {/* Batch Clear All Invoices with Stock Choice */}
      {batchClearSalesOpen && (
        <DeleteRecordModal
          isOpen={batchClearSalesOpen}
          onClose={() => setBatchClearSalesOpen(false)}
          title="Clear Complete Sales History"
          subtitle={`This will delete all ${salesHistory.length} completed invoice records from cloud database`}
          recordType="sale"
          isBatch={true}
          onConfirm={async (adjustStock) => {
            setSalesHistory([]);
            await dataService.clearAllSales(adjustStock);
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

      {productForLotPick && (
        <Modal
          isOpen={!!productForLotPick}
          onClose={() => setProductForLotPick(null)}
          title={`Select Selling Rate`}
          subtitle={`${productForLotPick.name} (${productForLotPick.sku})`}
          maxWidth="440px"
          footer={
            <Button variant="outlined" onClick={() => setProductForLotPick(null)} type="button">
              Cancel
            </Button>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <p style={{ fontSize: '12.5px', color: 'var(--color-neutral-600)' }}>
              Multiple stock rates are available for this item. Pick which rate to add to the bill:
            </p>
            {getSellableRateOptions(productForLotPick).map((lot, idx) => {
              const inCartQty = cart
                .filter(
                  c =>
                    c.productId === productForLotPick.id &&
                    (c.lotId === lot.id || Math.abs(c.unitPrice - lot.sellingPrice) < 0.01)
                )
                .reduce((s, c) => s + c.quantity, 0);
              const remainingQty = Math.max(0, lot.quantity - inCartQty);

              return (
                <button
                  key={lot.id}
                  type="button"
                  disabled={remainingQty <= 0}
                  onClick={() => {
                    addLotToCart(productForLotPick, lot);
                    setProductForLotPick(null);
                  }}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1.5px solid var(--color-neutral-300)',
                    backgroundColor: remainingQty <= 0 ? 'var(--color-neutral-100)' : '#FFFFFF',
                    cursor: remainingQty <= 0 ? 'not-allowed' : 'pointer',
                    opacity: remainingQty <= 0 ? 0.55 : 1,
                    textAlign: 'left',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--color-primary-800)' }}>
                      ₹{lot.sellingPrice.toLocaleString('en-IN')} / {productForLotPick.unit}
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--color-neutral-600)', marginTop: '2px' }}>
                      Stock # {idx + 1}: <strong>{lot.quantity} {productForLotPick.unit}</strong> in showroom
                      {inCartQty > 0 ? ` (${inCartQty} already in cart)` : ''}
                    </div>
                  </div>
                  <Badge variant={remainingQty > 0 ? 'success' : 'neutral'} size="sm">
                    {remainingQty > 0 ? '+ Add 1' : 'Max in cart'}
                  </Badge>
                </button>
              );
            })}
          </div>
        </Modal>
      )}

      {saleForWhatsApp && (() => {
        const linkedCust = customers.find(
          c => c.id === saleForWhatsApp.customerId || (saleForWhatsApp.customerPhone && c.phone === saleForWhatsApp.customerPhone)
        );
        const targetPhone = saleForWhatsApp.customerPhone || linkedCust?.phone || '';
        return (
          <WhatsAppComposeModal
            isOpen={!!saleForWhatsApp}
            onClose={() => setSaleForWhatsApp(null)}
            title={`WhatsApp Payment Reminder • ${saleForWhatsApp.invoiceNumber}`}
            subtitle={`Customer: ${saleForWhatsApp.customerName}${targetPhone ? ` • ${targetPhone}` : ''}`}
            recipients={[{ id: saleForWhatsApp.id, name: saleForWhatsApp.customerName, phone: targetPhone }]}
            initialMessage={buildPendingPaymentWhatsAppMessage(saleForWhatsApp)}
            templateCategory="pending_payment"
          />
        );
      })()}
    </>
  );
};
