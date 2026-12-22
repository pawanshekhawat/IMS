import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Receipt, CheckSquare } from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Button } from '../components/ui/Button';
import type {
  Electrician,
  ElectricianManualPurchase,
  ElectricianSite,
  ElectricianSiteRequirement,
  ElectricianSiteStatus,
  Product,
  Sale,
} from '../types';
import { dataService } from '../services/dataService';

interface ElectricianSiteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  electricians: Electrician[];
  products: Product[];
  sales: Sale[];
  defaultElectricianId?: string;
  siteToEdit?: ElectricianSite | null;
}

export const ElectricianSiteModal: React.FC<ElectricianSiteModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  electricians,
  products,
  sales,
  defaultElectricianId,
  siteToEdit = null,
}) => {
  const [electricianId, setElectricianId] = useState('');
  const [siteName, setSiteName] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [status, setStatus] = useState<ElectricianSiteStatus>('Confirmed');
  const [confirmedSummary, setConfirmedSummary] = useState('');
  const [requirements, setRequirements] = useState<ElectricianSiteRequirement[]>([]);
  const [linkedSaleIds, setLinkedSaleIds] = useState<string[]>([]);
  const [manualPurchasedItems, setManualPurchasedItems] = useState<ElectricianManualPurchase[]>([]);
  const [notes, setNotes] = useState('');
  const [saleSearch, setSaleSearch] = useState('');

  // Draft requirement inputs
  const [reqItemName, setReqItemName] = useState('');
  const [reqSpec, setReqSpec] = useState('');
  const [reqQty, setReqQty] = useState(1);
  const [reqUnit, setReqUnit] = useState('pcs');

  // Draft manual purchase inputs
  const [manProdName, setManProdName] = useState('');
  const [manQty, setManQty] = useState(1);
  const [manUnit, setManUnit] = useState('pcs');
  const [manAmount, setManAmount] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (siteToEdit) {
      setElectricianId(siteToEdit.electricianId);
      setSiteName(siteToEdit.siteName || '');
      setClientName(siteToEdit.clientName || '');
      setClientPhone(siteToEdit.clientPhone || '');
      setSiteAddress(siteToEdit.siteAddress || '');
      setVisitDate(siteToEdit.visitDate || new Date().toISOString().split('T')[0]);
      setStatus(siteToEdit.status || 'Confirmed');
      setConfirmedSummary(siteToEdit.confirmedSummary || '');
      setRequirements(siteToEdit.requirements || []);
      setLinkedSaleIds(siteToEdit.linkedSaleIds || []);
      setManualPurchasedItems(siteToEdit.manualPurchasedItems || []);
      setNotes(siteToEdit.notes || '');
    } else {
      setElectricianId(defaultElectricianId || electricians[0]?.id || '');
      setSiteName('');
      setClientName('');
      setClientPhone('');
      setSiteAddress('');
      setVisitDate(new Date().toISOString().split('T')[0]);
      setStatus('Confirmed');
      setConfirmedSummary('');
      setRequirements([]);
      setLinkedSaleIds([]);
      setManualPurchasedItems([]);
      setNotes('');
    }
    setSaleSearch('');
    setError('');
  }, [isOpen, siteToEdit, defaultElectricianId, electricians]);

  const handleAddRequirement = () => {
    if (!reqItemName.trim()) return;
    setRequirements(prev => [
      ...prev,
      {
        id: `req_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
        itemName: reqItemName.trim(),
        specification: reqSpec.trim() || undefined,
        quantity: Math.max(1, reqQty || 1),
        unit: reqUnit.trim() || 'pcs',
        confirmed: true,
      },
    ]);
    setReqItemName('');
    setReqSpec('');
    setReqQty(1);
  };

  const handleAddManualPurchase = () => {
    if (!manProdName.trim()) return;
    setManualPurchasedItems(prev => [
      ...prev,
      {
        id: `mp_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
        productName: manProdName.trim(),
        quantity: Math.max(1, manQty || 1),
        unit: manUnit.trim() || 'pcs',
        amount: Math.max(0, manAmount || 0),
      },
    ]);
    setManProdName('');
    setManQty(1);
    setManAmount(0);
  };

  const toggleLinkedSale = (saleId: string) => {
    setLinkedSaleIds(prev =>
      prev.includes(saleId) ? prev.filter(id => id !== saleId) : [...prev, saleId]
    );
  };

  const handleSave = async () => {
    const elec = electricians.find(e => e.id === electricianId);
    if (!elec) {
      setError('Please select an electrician.');
      return;
    }
    if (!siteName.trim()) {
      setError('Site / Project name is required.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const payload = {
        electricianId: elec.id,
        electricianName: elec.name,
        siteName: siteName.trim(),
        clientName: clientName.trim() || undefined,
        clientPhone: clientPhone.trim() || undefined,
        siteAddress: siteAddress.trim() || undefined,
        visitDate: visitDate || new Date().toISOString().split('T')[0],
        status,
        confirmedSummary: confirmedSummary.trim() || undefined,
        requirements,
        linkedSaleIds,
        manualPurchasedItems,
        notes: notes.trim() || undefined,
      };

      if (siteToEdit) {
        await dataService.updateElectricianSite(siteToEdit.id, payload);
      } else {
        await dataService.createElectricianSite(payload);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save site details');
    } finally {
      setLoading(false);
    }
  };

  const filteredSales = sales.filter(s => {
    if (!saleSearch.trim()) return true;
    const q = saleSearch.toLowerCase();
    return (
      s.invoiceNumber.toLowerCase().includes(q) ||
      s.customerName.toLowerCase().includes(q) ||
      (s.customerPhone && s.customerPhone.includes(q))
    );
  });

  const linkedTotal = sales
    .filter(s => linkedSaleIds.includes(s.id))
    .reduce((sum, s) => sum + (s.grandTotal || 0), 0);
  const manualTotal = manualPurchasedItems.reduce((sum, m) => sum + (m.amount || 0), 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={siteToEdit ? `Edit Site • ${siteToEdit.siteName}` : 'Add Electrician Site & Requirements'}
      subtitle="Track confirmed site requirements alongside linked invoices & actual purchased products"
      maxWidth="840px"
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-primary-800)' }}>
            Total Completed / Purchased Value: ₹{(linkedTotal + manualTotal).toLocaleString('en-IN')}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button variant="outlined" onClick={onClose} type="button">
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSave} isLoading={loading} type="button">
              {siteToEdit ? 'Save Site Changes' : 'Save Site Record'}
            </Button>
          </div>
        </div>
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

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
          <Select
            label="Electrician *"
            value={electricianId}
            onChange={(e) => setElectricianId(e.target.value)}
            options={electricians.map(e => ({ value: e.id, label: `${e.name} (${e.phone})` }))}
          />
          <Input
            label="Site / Project Name *"
            placeholder="e.g. Sharma Villa / Hotel Project"
            value={siteName}
            onChange={(e) => setSiteName(e.target.value)}
          />
          <Select
            label="Site Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as ElectricianSiteStatus)}
            options={[
              { value: 'Lead', label: 'Lead / Inquiry' },
              { value: 'Confirmed', label: 'Confirmed Requirements' },
              { value: 'In Progress', label: 'In Progress' },
              { value: 'Completed', label: 'Completed' },
            ]}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px' }}>
          <Input
            label="Client / Owner Name"
            placeholder="Site owner name"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
          />
          <Input
            label="Client Mobile"
            placeholder="Phone number"
            value={clientPhone}
            onChange={(e) => setClientPhone(e.target.value)}
          />
          <Input
            label="Date"
            type="date"
            value={visitDate}
            onChange={(e) => setVisitDate(e.target.value)}
          />
          <Input
            label="Site Address"
            placeholder="Location / area"
            value={siteAddress}
            onChange={(e) => setSiteAddress(e.target.value)}
          />
        </div>

        {/* Confirmed Requirements Section */}
        <div style={{
          padding: '14px',
          borderRadius: '10px',
          backgroundColor: '#FFFBEB',
          border: '1px solid #FDE68A',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}>
          <div style={{ fontSize: '13px', fontWeight: 800, color: '#92400E', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CheckSquare size={15} /> Requirements Confirmed at Site Time ({requirements.length})
          </div>

          <Input
            label="Quick Requirement Summary (Optional)"
            placeholder="e.g. Complete 3BHK ceiling COB + profile lights + switches confirmed"
            value={confirmedSummary}
            onChange={(e) => setConfirmedSummary(e.target.value)}
          />

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.3fr 0.7fr 0.7fr auto', gap: '8px', alignItems: 'end' }}>
            <div>
              <Input
                label="Item / Product Requirement"
                placeholder="Type or pick product..."
                value={reqItemName}
                onChange={(e) => setReqItemName(e.target.value)}
                list="elec-prod-suggestions"
              />
              <datalist id="elec-prod-suggestions">
                {products.map(p => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </div>
            <Input
              label="Spec / Watt / Color"
              placeholder="e.g. 12W 3000K"
              value={reqSpec}
              onChange={(e) => setReqSpec(e.target.value)}
            />
            <Input
              label="Qty"
              type="number"
              min="1"
              value={reqQty}
              onChange={(e) => setReqQty(Number(e.target.value))}
            />
            <Input
              label="Unit"
              value={reqUnit}
              onChange={(e) => setReqUnit(e.target.value)}
            />
            <Button variant="secondary" size="sm" icon={<Plus size={14} />} onClick={handleAddRequirement} type="button">
              Add
            </Button>
          </div>

          {requirements.length > 0 && (
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #FDE68A', maxHeight: '140px', overflowY: 'auto' }}>
              {requirements.map((r, i) => (
                <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderBottom: '1px solid #FEF3C7', fontSize: '12px' }}>
                  <div>
                    <strong>{i + 1}. {r.itemName}</strong>
                    {r.specification && <span style={{ color: '#64748B' }}> ({r.specification})</span>}
                    {' — '}<strong>{r.quantity} {r.unit || 'pcs'}</strong>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={r.confirmed}
                        onChange={(e) =>
                          setRequirements(prev => prev.map(x => (x.id === r.id ? { ...x, confirmed: e.target.checked } : x)))
                        }
                      />
                      Confirmed
                    </label>
                    <button
                      type="button"
                      onClick={() => setRequirements(prev => prev.filter(x => x.id !== r.id))}
                      style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#DC2626' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Linked Showroom Invoices (Actual Products Sold) */}
        <div style={{
          padding: '14px',
          borderRadius: '10px',
          backgroundColor: '#ECFDF5',
          border: '1px solid #A7F3D0',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, color: '#064D3D', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Receipt size={15} /> Actually Purchased / Link Showroom Invoices ({linkedSaleIds.length} selected • ₹{linkedTotal.toLocaleString('en-IN')})
            </span>
            <div style={{ width: '220px' }}>
              <Input
                placeholder="Search INV-# or customer..."
                value={saleSearch}
                onChange={(e) => setSaleSearch(e.target.value)}
              />
            </div>
          </div>

          <div style={{ maxHeight: '150px', overflowY: 'auto', backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #CBD5E1' }}>
            {filteredSales.slice(0, 40).map(s => {
              const checked = linkedSaleIds.includes(s.id);
              return (
                <label
                  key={s.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '7px 10px',
                    borderBottom: '1px solid #F1F5F9',
                    cursor: 'pointer',
                    fontSize: '12px',
                    backgroundColor: checked ? '#F0FDF4' : '#FFFFFF',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input type="checkbox" checked={checked} onChange={() => toggleLinkedSale(s.id)} />
                    <strong style={{ color: '#064D3D' }}>{s.invoiceNumber}</strong>
                    <span>{s.customerName}</span>
                    <span style={{ color: '#64748B', fontSize: '11px' }}>
                      ({s.items.length} items • {new Date(s.createdAt).toLocaleDateString('en-IN')})
                    </span>
                  </div>
                  <strong>₹{s.grandTotal.toLocaleString('en-IN')}</strong>
                </label>
              );
            })}
          </div>

          {/* Optional Direct / Manual Purchased Items */}
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#064D3D', marginTop: '4px' }}>
            Or Add Additional Purchased Items Manually (₹{manualTotal.toLocaleString('en-IN')}):
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 0.7fr 0.7fr 1fr auto', gap: '8px', alignItems: 'end' }}>
            <Input
              label="Product Sold"
              placeholder="Product name"
              value={manProdName}
              onChange={(e) => setManProdName(e.target.value)}
            />
            <Input label="Qty" type="number" min="1" value={manQty} onChange={(e) => setManQty(Number(e.target.value))} />
            <Input label="Unit" value={manUnit} onChange={(e) => setManUnit(e.target.value)} />
            <Input label="Amount (₹)" type="number" min="0" value={manAmount} onChange={(e) => setManAmount(Number(e.target.value))} />
            <Button variant="secondary" size="sm" icon={<Plus size={14} />} onClick={handleAddManualPurchase} type="button">
              Add
            </Button>
          </div>

          {manualPurchasedItems.length > 0 && (
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #CBD5E1' }}>
              {manualPurchasedItems.map((m, i) => (
                <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderBottom: '1px solid #F1F5F9', fontSize: '12px' }}>
                  <span>{i + 1}. <strong>{m.productName}</strong> — {m.quantity} {m.unit}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <strong>₹{m.amount.toLocaleString('en-IN')}</strong>
                    <button
                      type="button"
                      onClick={() => setManualPurchasedItems(prev => prev.filter(x => x.id !== m.id))}
                      style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#DC2626' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <Input
          label="Site Notes"
          placeholder="Commission / site remarks / follow-up details"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    </Modal>
  );
};
