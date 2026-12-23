import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Plus,
  Minus,
  Trash2,
  Search,
  Printer,
  Edit3,
  ShoppingCart,
  CheckCircle2,
  Clock,
  Sparkles,
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Table, type TableColumn } from '../components/ui/Table';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { QuotationPrintModal } from '../crud/QuotationPrintModal';
import { dataService } from '../services/dataService';
import type { Customer, Product, Quotation, QuotationItem, QuotationStatus } from '../types';

function defaultValidUntilDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 15);
  return d.toISOString().split('T')[0];
}

export const Quotations: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'builder' | 'list'>('builder');
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);

  // Product picker filters
  const [productSearch, setProductSearch] = useState('');
  const [catalogScope, setCatalogScope] = useState<'ALL' | 'GST' | 'NON_GST'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Custom / Non-catalog item fields
  const [customItemName, setCustomItemName] = useState('');
  const [customItemRate, setCustomItemRate] = useState('');
  const [customItemQty, setCustomItemQty] = useState('1');
  const [customItemUnit, setCustomItemUnit] = useState('pcs');

  // Quotation Draft State
  const [editingQuotationId, setEditingQuotationId] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [referenceTitle, setReferenceTitle] = useState('');
  const [validUntil, setValidUntil] = useState(defaultValidUntilDate);
  const [taxMode, setTaxMode] = useState<'included' | 'added' | 'none'>('included');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [quoteItems, setQuoteItems] = useState<QuotationItem[]>([]);
  const [saving, setSaving] = useState(false);

  // List search & modals
  const [listSearch, setListSearch] = useState('');
  const [quoteForPdf, setQuoteForPdf] = useState<Quotation | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: React.ReactNode;
    confirmText?: string;
    variant?: 'danger' | 'warning' | 'primary' | 'info';
    isAlertOnly?: boolean;
    onConfirm?: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
  });

  const showNotice = (title: string, message: string, variant: 'warning' | 'danger' | 'info' | 'primary' = 'warning') => {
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

  const loadData = async (force = false) => {
    const [pList, cList, qList] = await Promise.all([
      dataService.getProducts(force),
      dataService.getCustomers(force),
      dataService.getQuotations(force),
    ]);
    setProducts(pList);
    setCustomers(cList);
    setQuotations(qList);
  };

  useEffect(() => {
    loadData();
  }, []);

  // Pricing totals calculation
  const subtotal = quoteItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const taxRate = taxMode === 'none' ? 0 : 18;
  let taxAmount = 0;
  let grandTotal = 0;

  if (taxMode === 'none') {
    taxAmount = 0;
    grandTotal = Math.max(0, subtotal - discountAmount);
  } else if (taxMode === 'included') {
    const netBase = Math.max(0, subtotal - discountAmount);
    taxAmount = Math.round(((netBase * 18) / 118 + Number.EPSILON) * 100) / 100;
    grandTotal = netBase;
  } else {
    taxAmount = Math.round(((subtotal * 18) / 100 + Number.EPSILON) * 100) / 100;
    grandTotal = Math.max(0, subtotal + taxAmount - discountAmount);
  }

  const resetBuilder = () => {
    setEditingQuotationId(null);
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setCustomerAddress('');
    setCustomerGstin('');
    setReferenceTitle('');
    setValidUntil(defaultValidUntilDate());
    setTaxMode('included');
    setDiscountAmount(0);
    setNotes('');
    setQuoteItems([]);
  };

  const handleSelectCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    if (!custId) {
      setCustomerName('');
      setCustomerPhone('');
      setCustomerEmail('');
      setCustomerAddress('');
      setCustomerGstin('');
    } else {
      const cust = customers.find(c => c.id === custId);
      if (cust) {
        setCustomerName(cust.name);
        setCustomerPhone(cust.phone || '');
        setCustomerEmail(cust.email || '');
        setCustomerAddress(cust.address || '');
        setCustomerGstin(cust.gstin || '');
      }
    }
  };

  const handleAddCatalogProduct = (p: Product) => {
    const existingIdx = quoteItems.findIndex(item => item.productId === p.id);
    if (existingIdx > -1) {
      const updated = [...quoteItems];
      updated[existingIdx].quantity += 1;
      updated[existingIdx].total = updated[existingIdx].quantity * updated[existingIdx].unitPrice;
      setQuoteItems(updated);
    } else {
      setQuoteItems([
        ...quoteItems,
        {
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          unitPrice: p.sellingPrice,
          catalogPrice: p.sellingPrice,
          costPrice: p.costPrice,
          quantity: 1,
          unit: p.unit || 'pcs',
          total: p.sellingPrice,
          isNonGst: Boolean(p.isNonGst),
        },
      ]);
    }
  };

  const handleAddCustomItem = () => {
    const cleanName = customItemName.trim();
    const rate = Number(customItemRate || 0);
    const qty = Math.max(1, Number(customItemQty || 1));
    if (!cleanName) {
      showNotice('Item Name Required', 'Please enter a description for the custom estimate item.', 'warning');
      return;
    }
    setQuoteItems([
      ...quoteItems,
      {
        productName: cleanName,
        sku: 'CUSTOM',
        unitPrice: Math.max(0, rate),
        quantity: qty,
        unit: customItemUnit,
        total: Math.max(0, rate) * qty,
      },
    ]);
    setCustomItemName('');
    setCustomItemRate('');
    setCustomItemQty('1');
  };

  const handleUpdateItemPrice = (idx: number, newPrice: number) => {
    const updated = [...quoteItems];
    const cleanPrice = Math.max(0, newPrice);
    updated[idx].unitPrice = cleanPrice;
    updated[idx].total = cleanPrice * updated[idx].quantity;
    setQuoteItems(updated);
  };

  const handleUpdateItemQty = (idx: number, newQty: number) => {
    if (newQty <= 0) {
      setQuoteItems(quoteItems.filter((_, i) => i !== idx));
      return;
    }
    const updated = [...quoteItems];
    updated[idx].quantity = newQty;
    updated[idx].total = newQty * updated[idx].unitPrice;
    setQuoteItems(updated);
  };

  const handleSaveQuotation = async (openPdfAfter = false) => {
    if (!customerName.trim()) {
      showNotice('Customer / Purchaser Required', 'Please enter the customer or purchaser name for this quotation.', 'warning');
      return;
    }
    if (quoteItems.length === 0) {
      showNotice('Empty Quotation', 'Please add at least one product or custom estimate item before saving.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        customerId: selectedCustomerId || undefined,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || undefined,
        customerEmail: customerEmail.trim() || undefined,
        customerAddress: customerAddress.trim() || undefined,
        customerGstin: taxMode !== 'none' && customerGstin.trim() ? customerGstin.trim().toUpperCase() : undefined,
        referenceTitle: referenceTitle.trim() || undefined,
        items: quoteItems,
        subtotal,
        discountAmount,
        taxMode,
        taxRate,
        taxAmount,
        grandTotal,
        validUntil,
        status: (openPdfAfter ? 'Sent' : 'Draft') as QuotationStatus,
        notes: notes.trim() || undefined,
      };

      let saved: Quotation;
      if (editingQuotationId) {
        saved = await dataService.updateQuotation(editingQuotationId, payload);
      } else {
        saved = await dataService.createQuotation(payload);
      }

      await loadData(true);
      resetBuilder();
      setActiveTab('list');
      if (openPdfAfter) {
        setQuoteForPdf(saved);
      } else {
        showNotice('Quotation Saved', `Estimate ${saved.quoteNumber} for ${saved.customerName} saved to cloud.`, 'primary');
      }
    } catch (err: any) {
      showNotice('Save Failed', err?.message || 'Could not save quotation.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadIntoBuilder = (q: Quotation) => {
    setEditingQuotationId(q.id);
    setSelectedCustomerId(q.customerId || '');
    setCustomerName(q.customerName || '');
    setCustomerPhone(q.customerPhone || '');
    setCustomerEmail(q.customerEmail || '');
    setCustomerAddress(q.customerAddress || '');
    setCustomerGstin(q.customerGstin || '');
    setReferenceTitle(q.referenceTitle || '');
    setValidUntil(q.validUntil || defaultValidUntilDate());
    setTaxMode(q.taxMode || 'included');
    setDiscountAmount(q.discountAmount || 0);
    setNotes(q.notes || '');
    setQuoteItems(JSON.parse(JSON.stringify(q.items || [])));
    setActiveTab('builder');
  };

  const handleDeleteQuotation = (q: Quotation) => {
    setConfirmDialog({
      isOpen: true,
      title: `Delete Quotation #${q.quoteNumber}`,
      message: `Are you sure you want to permanently delete quotation #${q.quoteNumber} for ${q.customerName} (₹${q.grandTotal.toLocaleString('en-IN')})?`,
      confirmText: 'Yes, Delete',
      variant: 'danger',
      isAlertOnly: false,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setQuotations(prev => prev.filter(x => x.id !== q.id));
        try {
          await dataService.deleteQuotation(q.id);
        } catch (err: any) {
          showNotice('Delete Failed', err?.message || 'Failed to delete quotation.', 'danger');
          loadData(true);
        }
      },
    });
  };

  const handleConvertToBill = async (q: Quotation) => {
    try {
      await dataService.updateQuotation(q.id, { status: 'Converted' });
    } catch {
      // non-fatal status update
    }
    navigate('/sales', { state: { fromQuotation: q } });
  };

  // Filtered catalog products for left pane
  const scopedProducts = products.filter(p => {
    if (catalogScope === 'GST') return !p.isNonGst;
    if (catalogScope === 'NON_GST') return Boolean(p.isNonGst);
    return true;
  });
  const categories = ['ALL', ...Array.from(new Set(scopedProducts.map(p => p.category)))];
  const filteredCatalog = scopedProducts.filter(p => {
    const matchCat = categoryFilter === 'ALL' || p.category === categoryFilter;
    const q = productSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.barcode && p.barcode.includes(q));
    return matchCat && matchSearch;
  });

  const filteredQuotations = quotations.filter(q => {
    const term = (listSearch || productSearch).trim().toLowerCase();
    if (!term) return true;
    return (
      q.quoteNumber.toLowerCase().includes(term) ||
      q.customerName.toLowerCase().includes(term) ||
      (q.customerPhone && q.customerPhone.toLowerCase().includes(term)) ||
      (q.referenceTitle && q.referenceTitle.toLowerCase().includes(term))
    );
  });

  const quoteColumns: TableColumn<Quotation>[] = [
    {
      header: 'Quote # & Date',
      accessor: (q) => (
        <div>
          <div style={{ fontWeight: 800, color: 'var(--color-primary-800)', fontSize: '13px' }}>
            {q.quoteNumber}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)', marginTop: '2px' }}>
            {new Date(q.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
          </div>
        </div>
      ),
    },
    {
      header: 'Customer / Purchaser',
      accessor: (q) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--color-neutral-900)' }}>{q.customerName}</div>
          {q.referenceTitle && (
            <div style={{ fontSize: '11px', color: 'var(--color-primary-700)', fontWeight: 600 }}>
              {q.referenceTitle}
            </div>
          )}
          {q.customerPhone && (
            <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)' }}>{q.customerPhone}</div>
          )}
        </div>
      ),
    },
    {
      header: 'Items & Tax Basis',
      accessor: (q) => (
        <div>
          <div style={{ fontSize: '12px', fontWeight: 600 }}>
            {q.items.length} item(s) ({q.items.reduce((s, i) => s + i.quantity, 0)} qty)
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)' }}>
            {q.taxMode === 'none' ? 'Without GST (Net)' : q.taxMode === 'included' ? 'GST Included' : '+18% GST Added'}
          </div>
        </div>
      ),
    },
    {
      header: 'Estimate Total',
      accessor: (q) => (
        <span style={{ fontWeight: 800, fontSize: '14px', color: 'var(--color-primary-800)' }}>
          ₹{q.grandTotal.toLocaleString('en-IN')}
        </span>
      ),
      align: 'right',
    },
    {
      header: 'Valid Until',
      accessor: (q) => (
        <span style={{ fontSize: '12px', color: 'var(--color-neutral-700)' }}>
          {q.validUntil
            ? new Date(`${q.validUntil}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
            : '—'}
        </span>
      ),
      align: 'center',
    },
    {
      header: 'Status',
      accessor: (q) => {
        const variant =
          q.status === 'Accepted' || q.status === 'Converted'
            ? 'success'
            : q.status === 'Sent'
            ? 'primary'
            : q.status === 'Expired'
            ? 'danger'
            : 'warning';
        return <Badge variant={variant}>{q.status}</Badge>;
      },
      align: 'center',
    },
    {
      header: 'Actions',
      accessor: (q) => (
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '6px' }}>
          <Button
            variant="tertiary"
            size="sm"
            icon={<Printer size={13} />}
            onClick={() => setQuoteForPdf(q)}
          >
            PDF / Send
          </Button>
          <Button
            variant="outlined"
            size="sm"
            icon={<Edit3 size={13} />}
            onClick={() => handleLoadIntoBuilder(q)}
          >
            Edit
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<ShoppingCart size={13} />}
            onClick={() => handleConvertToBill(q)}
            title="Convert Quotation into Sale Bill"
          >
            Bill
          </Button>
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 size={13} />}
            onClick={() => handleDeleteQuotation(q)}
          >
            Delete
          </Button>
        </div>
      ),
      align: 'right',
    },
  ];

  return (
    <>
      <Header
        title="Quotations & Price Estimates"
        subtitle="Create estimated price quotes for purchasers/customers and export ready-to-send PDFs"
        quickActionLabel={activeTab === 'builder' ? `Saved Quotations (${quotations.length})` : 'Create New Quotation'}
        onQuickAction={() => setActiveTab(activeTab === 'builder' ? 'list' : 'builder')}
        onSearch={activeTab === 'builder' ? setProductSearch : setListSearch}
      />

      {/* Mode Tabs */}
      <div style={{ padding: '16px 28px 0 28px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <button
          type="button"
          onClick={() => setActiveTab('builder')}
          style={{
            padding: '8px 20px',
            borderRadius: '9999px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            backgroundColor: activeTab === 'builder' ? 'var(--color-primary-800)' : '#FFFFFF',
            color: activeTab === 'builder' ? '#FFFFFF' : 'var(--color-neutral-700)',
            boxShadow: activeTab === 'builder' ? '0 2px 8px rgba(6, 77, 61, 0.25)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Sparkles size={15} />
          <span>{editingQuotationId ? 'Editing Quotation' : 'Create Quotation'} ({quoteItems.length} items)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('list')}
          style={{
            padding: '8px 20px',
            borderRadius: '9999px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            backgroundColor: activeTab === 'list' ? 'var(--color-primary-800)' : '#FFFFFF',
            color: activeTab === 'list' ? '#FFFFFF' : 'var(--color-neutral-700)',
            boxShadow: activeTab === 'list' ? '0 2px 8px rgba(6, 77, 61, 0.25)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <FileText size={15} />
          <span>Saved Quotations ({quotations.length})</span>
        </button>
      </div>

      {activeTab === 'builder' ? (
        <div
          className="responsive-builder-grid"
          style={{
            padding: '20px 28px',
            display: 'grid',
            gridTemplateColumns: '1fr 520px',
            gap: '22px',
            flex: 1,
            overflow: 'hidden',
            height: 'calc(100vh - 154px)',
          }}
        >
          {/* LEFT: Catalog Picker + Custom Item Entry */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', overflow: 'hidden' }}>
            {/* Search & Catalog Scope */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '200px' }}>
                <Input
                  placeholder="Search GST or Without-GST products by name, SKU..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  icon={<Search size={16} />}
                />
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                {[
                  { id: 'ALL', label: 'All Items' },
                  { id: 'GST', label: 'GST Items' },
                  { id: 'NON_GST', label: 'Without GST' },
                ].map(s => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setCatalogScope(s.id as 'ALL' | 'GST' | 'NON_GST');
                      setCategoryFilter('ALL');
                    }}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '9999px',
                      border: '1px solid var(--color-neutral-300)',
                      backgroundColor: catalogScope === s.id ? '#064D3D' : '#FFFFFF',
                      color: catalogScope === s.id ? '#FFFFFF' : '#334155',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Chips */}
            <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
              {categories.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '9999px',
                    border: '1px solid var(--color-neutral-300)',
                    backgroundColor: categoryFilter === cat ? 'var(--color-primary-800)' : '#FFFFFF',
                    color: categoryFilter === cat ? '#FFFFFF' : 'var(--color-neutral-700)',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {cat === 'ALL' ? 'All Categories' : cat}
                </button>
              ))}
            </div>

            {/* Custom / Manual Estimate Item Adder */}
            <div style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-lg)',
              backgroundColor: '#FFFFFF',
              border: '1px dashed var(--color-primary-600)',
              display: 'grid',
              gridTemplateColumns: '1.6fr 0.7fr 0.55fr 0.65fr auto',
              gap: '8px',
              alignItems: 'center',
            }}>
              <input
                type="text"
                placeholder="+ Custom item / service description..."
                value={customItemName}
                onChange={(e) => setCustomItemName(e.target.value)}
                style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px' }}
              />
              <input
                type="number"
                min="0"
                placeholder="Est. ₹"
                value={customItemRate}
                onChange={(e) => setCustomItemRate(e.target.value)}
                style={{ padding: '7px 8px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px' }}
              />
              <input
                type="number"
                min="1"
                placeholder="Qty"
                value={customItemQty}
                onChange={(e) => setCustomItemQty(e.target.value)}
                style={{ padding: '7px 8px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px' }}
              />
              <select
                value={customItemUnit}
                onChange={(e) => setCustomItemUnit(e.target.value)}
                style={{ padding: '7px 6px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px' }}
              >
                <option value="pcs">pcs</option>
                <option value="meters">m</option>
                <option value="sets">sets</option>
                <option value="boxes">boxes</option>
                <option value="job">job</option>
              </select>
              <Button variant="primary" size="sm" icon={<Plus size={13} />} onClick={handleAddCustomItem} type="button">
                Add
              </Button>
            </div>

            {/* Catalog Products Grid */}
            <div style={{
              flex: 1,
              overflowY: 'auto',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
              alignContent: 'start',
              gap: '12px',
              paddingRight: '4px',
            }}>
              {filteredCatalog.map(p => (
                <div
                  key={p.id}
                  onClick={() => handleAddCatalogProduct(p)}
                  style={{
                    padding: '12px',
                    backgroundColor: '#FFFFFF',
                    borderRadius: 'var(--radius-lg)',
                    border: '1px solid var(--color-neutral-300)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '8px',
                    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#064D3D';
                    e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--color-neutral-300)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                      <span style={{ fontSize: '10px', fontWeight: 700, color: '#64748B' }}>{p.sku}</span>
                      <Badge variant={p.isNonGst ? 'warning' : 'success'} size="sm">
                        {p.isNonGst ? 'No GST' : 'GST'}
                      </Badge>
                    </div>
                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F172A', lineHeight: 1.3 }}>
                      {p.name}
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px solid #F1F5F9' }}>
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: 800, color: '#064D3D' }}>
                        ₹{p.sellingPrice.toLocaleString('en-IN')}
                      </div>
                      <div style={{ fontSize: '10px', color: '#64748B' }}>
                        Cost: ₹{p.costPrice.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#064D3D' }}>+ Add</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: Quotation Draft Builder */}
          <div style={{
            backgroundColor: '#FFFFFF',
            borderRadius: 'var(--radius-xl)',
            border: '1px solid var(--color-neutral-300)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}>
            <div style={{
              padding: '14px 18px',
              borderBottom: '1px solid var(--color-neutral-300)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#F8FAFC',
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>
                  {editingQuotationId ? 'Edit Quotation Draft' : 'New Price Quotation'}
                </h3>
                <span style={{ fontSize: '11px', color: '#64748B' }}>
                  Customize estimated rates for each item before generating PDF
                </span>
              </div>
              {(quoteItems.length > 0 || editingQuotationId) && (
                <button
                  type="button"
                  onClick={resetBuilder}
                  style={{ border: 'none', background: 'none', color: '#DC2626', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Reset Draft
                </button>
              )}
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* Purchaser / Customer Info */}
              <Select
                label="Select Existing Customer / Purchaser (Optional)"
                value={selectedCustomerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                options={[
                  { value: '', label: '-- Enter New Purchaser / Customer Below --' },
                  ...customers.map(c => ({ value: c.id, label: `${c.name} (${c.phone || 'No phone'})` })),
                ]}
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <Input
                  label="Purchaser / Customer Name *"
                  placeholder="Enter name or company"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
                <Input
                  label="Phone / WhatsApp"
                  placeholder="+91"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <Input
                  label="Project / Site Reference"
                  placeholder="e.g. Villa Lighting Quote"
                  value={referenceTitle}
                  onChange={(e) => setReferenceTitle(e.target.value)}
                />
                <Input
                  label="Valid Until Date"
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <Input
                  label="Address"
                  placeholder="City / Site address"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                />
                <Input
                  label="Email (Optional)"
                  placeholder="purchaser@email.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                />
              </div>

              {/* Estimated Items List */}
              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '10px' }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A', marginBottom: '8px' }}>
                  Quoted Items & Custom Estimate Prices ({quoteItems.length})
                </div>

                {quoteItems.length === 0 ? (
                  <div style={{
                    padding: '24px 12px',
                    textAlign: 'center',
                    backgroundColor: '#F8FAFC',
                    borderRadius: '10px',
                    border: '1px dashed #CBD5E1',
                    color: '#64748B',
                    fontSize: '12px',
                  }}>
                    Click products on the left or add a custom item to build this quotation.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {quoteItems.map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          backgroundColor: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                          <div>
                            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F172A' }}>
                              {item.productName}
                            </div>
                            <div style={{ fontSize: '10.5px', color: '#64748B' }}>
                              {item.sku}
                              {item.catalogPrice !== undefined && ` • MRP: ₹${item.catalogPrice.toLocaleString('en-IN')}`}
                              {item.costPrice !== undefined && ` • Cost: ₹${item.costPrice.toLocaleString('en-IN')}`}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setQuoteItems(quoteItems.filter((_, i) => i !== idx))}
                            style={{ border: 'none', background: 'none', color: '#DC2626', cursor: 'pointer' }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '11px', color: '#475569', fontWeight: 600 }}>Est. Rate ₹</span>
                            <input
                              type="number"
                              min="0"
                              value={item.unitPrice}
                              onChange={(e) => handleUpdateItemPrice(idx, Number(e.target.value))}
                              style={{
                                width: '88px',
                                padding: '4px 7px',
                                borderRadius: '6px',
                                border: '1.5px solid #064D3D',
                                fontSize: '12.5px',
                                fontWeight: 800,
                                color: '#064D3D',
                                backgroundColor: '#FFFFFF',
                              }}
                            />
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <button
                              type="button"
                              onClick={() => handleUpdateItemQty(idx, item.quantity - 1)}
                              style={{
                                width: '22px',
                                height: '22px',
                                borderRadius: '50%',
                                border: '1px solid #CBD5E1',
                                backgroundColor: '#FFFFFF',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Minus size={11} />
                            </button>
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) => handleUpdateItemQty(idx, Number(e.target.value))}
                              style={{
                                width: '44px',
                                textAlign: 'center',
                                padding: '3px',
                                borderRadius: '6px',
                                border: '1px solid #CBD5E1',
                                fontSize: '12px',
                                fontWeight: 700,
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => handleUpdateItemQty(idx, item.quantity + 1)}
                              style={{
                                width: '22px',
                                height: '22px',
                                borderRadius: '50%',
                                border: '1px solid #CBD5E1',
                                backgroundColor: '#FFFFFF',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Plus size={11} />
                            </button>
                          </div>

                          <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A', minWidth: '75px', textAlign: 'right' }}>
                            ₹{item.total.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Tax Mode, Discount & Notes */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.7fr', gap: '10px' }}>
                <Select
                  label="Quotation Tax Mode"
                  value={taxMode}
                  onChange={(e) => setTaxMode(e.target.value as 'included' | 'added' | 'none')}
                  options={[
                    { value: 'included', label: 'GST Included (18% inside prices)' },
                    { value: 'added', label: '+18% GST Extra on Subtotal' },
                    { value: 'none', label: 'Without GST (Net Estimate)' },
                  ]}
                />
                <Input
                  label="Discount (₹)"
                  type="number"
                  min="0"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(Number(e.target.value))}
                />
              </div>

              {taxMode !== 'none' && (
                <Input
                  label="Purchaser GSTIN (Optional)"
                  placeholder="e.g. 08AABCU9603R1ZM"
                  value={customerGstin}
                  onChange={(e) => setCustomerGstin(e.target.value)}
                />
              )}

              <Input
                label="Estimate Notes / Terms"
                placeholder="e.g. Installation extra / Delivery within 3 days"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {/* Footer Summary & Save Actions */}
            <div style={{
              padding: '14px 18px',
              borderTop: '1px solid var(--color-neutral-300)',
              backgroundColor: '#F8FAFC',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: '12px', color: '#475569' }}>
                  <div>Subtotal: ₹{subtotal.toLocaleString('en-IN')}</div>
                  {taxAmount > 0 && <div>GST ({taxRate}%): ₹{taxAmount.toLocaleString('en-IN')}</div>}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                    Estimated Total
                  </div>
                  <div style={{ fontSize: '22px', fontWeight: 900, color: '#064D3D' }}>
                    ₹{grandTotal.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '10px' }}>
                <Button
                  variant="outlined"
                  onClick={() => handleSaveQuotation(false)}
                  isLoading={saving}
                  disabled={quoteItems.length === 0}
                  type="button"
                >
                  Save Draft
                </Button>
                <Button
                  variant="tertiary"
                  icon={<Printer size={15} />}
                  onClick={() => handleSaveQuotation(true)}
                  isLoading={saving}
                  disabled={quoteItems.length === 0}
                  type="button"
                  style={{ fontWeight: 800 }}
                >
                  Save & Export PDF
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* SAVED QUOTATIONS LIST */
        <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <Badge variant="primary" size="md" icon={<FileText size={13} />}>
                {quotations.length} Total Quotations
              </Badge>
              <Badge variant="success" size="md" icon={<CheckCircle2 size={13} />}>
                {quotations.filter(q => q.status === 'Sent' || q.status === 'Accepted').length} Sent / Accepted
              </Badge>
              <Badge variant="warning" size="md" icon={<Clock size={13} />}>
                {quotations.filter(q => q.status === 'Draft').length} Drafts
              </Badge>
            </div>
            <div style={{ width: '280px' }}>
              <Input
                placeholder="Search quote #, customer, site..."
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                icon={<Search size={15} />}
              />
            </div>
          </div>

          <Table
            columns={quoteColumns}
            data={filteredQuotations}
            keyExtractor={(q) => q.id}
            emptyMessage="No quotations saved yet. Switch to 'Create Quotation' to build your first estimate."
          />
        </div>
      )}

      {/* Quotation PDF Preview / Print / Share Modal */}
      <QuotationPrintModal
        isOpen={!!quoteForPdf}
        onClose={() => setQuoteForPdf(null)}
        quotation={quoteForPdf}
      />

      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        variant={confirmDialog.variant}
        isAlertOnly={confirmDialog.isAlertOnly}
      />
    </>
  );
};

export default Quotations;
