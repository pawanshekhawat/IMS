import React from 'react';
import { Phone, MapPin, Calendar, Plus, MessageCircle, Edit3, Trash2, CheckCircle2, Building2 } from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import type { Electrician, ElectricianSite, Sale } from '../types';

interface ElectricianDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  electrician: Electrician | null;
  sites: ElectricianSite[];
  sales: Sale[];
  onEditElectrician: (elec: Electrician) => void;
  onSendWhatsApp: (elec: Electrician) => void;
  onAddSite: (elec: Electrician) => void;
  onEditSite: (site: ElectricianSite) => void;
  onDeleteSite: (site: ElectricianSite) => void;
}

export const ElectricianDetailsModal: React.FC<ElectricianDetailsModalProps> = ({
  isOpen,
  onClose,
  electrician,
  sites,
  sales,
  onEditElectrician,
  onSendWhatsApp,
  onAddSite,
  onEditSite,
  onDeleteSite,
}) => {
  if (!electrician) return null;

  const elecSites = sites.filter(s => s.electricianId === electrician.id);
  const completedSites = elecSites.filter(s => s.status === 'Completed');

  const getSitePurchasedDetails = (site: ElectricianSite) => {
    const linkedInvoices = sales.filter(s => (site.linkedSaleIds || []).includes(s.id));
    const invoiceAmount = linkedInvoices.reduce((sum, inv) => sum + (inv.grandTotal || 0), 0);
    const manualAmount = (site.manualPurchasedItems || []).reduce((sum, m) => sum + (m.amount || 0), 0);
    const productsList: Array<{ name: string; qty: number; unit: string; amount: number; source: string }> = [];

    linkedInvoices.forEach(inv => {
      (inv.items || []).forEach(it => {
        productsList.push({
          name: it.productName,
          qty: it.quantity,
          unit: it.unit,
          amount: it.total,
          source: inv.invoiceNumber,
        });
      });
    });

    (site.manualPurchasedItems || []).forEach(m => {
      productsList.push({
        name: m.productName,
        qty: m.quantity,
        unit: m.unit,
        amount: m.amount,
        source: 'Manual',
      });
    });

    return {
      linkedInvoices,
      productsList,
      totalPurchasedAmount: invoiceAmount + manualAmount,
    };
  };

  const totalCompletedProductAmount = elecSites.reduce(
    (sum, s) => sum + getSitePurchasedDetails(s).totalPurchasedAmount,
    0
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${electrician.name} — Electrician Profile & Sites`}
      subtitle={`Complete site history, confirmed requirements, and purchased product volume`}
      maxWidth="900px"
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', flexWrap: 'wrap', gap: '8px' }}>
          <Button variant="outlined" onClick={onClose} type="button">
            Close
          </Button>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Button variant="secondary" icon={<MessageCircle size={15} />} onClick={() => onSendWhatsApp(electrician)} type="button">
              Send WhatsApp
            </Button>
            <Button variant="outlined" icon={<Edit3 size={15} />} onClick={() => onEditElectrician(electrician)} type="button">
              Edit Electrician
            </Button>
            <Button variant="primary" icon={<Plus size={15} />} onClick={() => onAddSite(electrician)} type="button">
              Add New Site
            </Button>
          </div>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Personal Info Banner */}
        <div style={{
          padding: '14px 18px',
          borderRadius: '12px',
          backgroundColor: '#F8FAFC',
          border: '1px solid #CBD5E1',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
          fontSize: '12.5px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Phone size={15} color="#064D3D" />
            <div>
              <div style={{ fontSize: '10.5px', color: '#64748B', fontWeight: 700 }}>MOBILE NUMBER</div>
              <strong>{electrician.phone || '—'}</strong>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Calendar size={15} color="#064D3D" />
            <div>
              <div style={{ fontSize: '10.5px', color: '#64748B', fontWeight: 700 }}>DATE OF BIRTH</div>
              <strong>{electrician.dob ? new Date(`${electrician.dob}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not set'}</strong>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <MapPin size={15} color="#064D3D" />
            <div>
              <div style={{ fontSize: '10.5px', color: '#64748B', fontWeight: 700 }}>ADDRESS / AREA</div>
              <strong>{[electrician.address, electrician.area].filter(Boolean).join(' • ') || '—'}</strong>
            </div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
          <div style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', borderLeft: '4px solid #064D3D', backgroundColor: '#FFFFFF' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>TOTAL SITES PROVIDED</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#064D3D', marginTop: '2px' }}>{elecSites.length}</div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', borderLeft: '4px solid #16A34A', backgroundColor: '#FFFFFF' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>COMPLETED SITES</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#16A34A', marginTop: '2px' }}>{completedSites.length}</div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', borderLeft: '4px solid #0369A1', backgroundColor: '#FFFFFF' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>TOTAL PRODUCT AMOUNT SOLD</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0369A1', marginTop: '2px' }}>
              ₹{totalCompletedProductAmount.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Sites List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Building2 size={16} color="#064D3D" /> Sites Provided &amp; Product Breakdown ({elecSites.length})
          </div>

          {elecSites.length === 0 ? (
            <div style={{ padding: '28px', textAlign: 'center', borderRadius: '10px', border: '1px dashed #CBD5E1', color: '#64748B', fontSize: '13px' }}>
              No sites recorded for {electrician.name} yet. Click <strong>Add New Site</strong> below to log a site and link products/invoices.
            </div>
          ) : (
            elecSites.map(site => {
              const details = getSitePurchasedDetails(site);
              return (
                <div
                  key={site.id}
                  style={{
                    border: '1px solid #CBD5E1',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    backgroundColor: '#FFFFFF',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '15px', fontWeight: 800, color: '#064D3D' }}>{site.siteName}</span>
                        <Badge
                          variant={
                            site.status === 'Completed'
                              ? 'success'
                              : site.status === 'Confirmed' || site.status === 'In Progress'
                              ? 'warning'
                              : 'secondary'
                          }
                          size="sm"
                        >
                          {site.status}
                        </Badge>
                      </div>
                      <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                        {site.clientName ? `Client: ${site.clientName}` : ''}
                        {site.clientPhone ? ` (${site.clientPhone})` : ''}
                        {site.siteAddress ? ` • 📍 ${site.siteAddress}` : ''}
                        {site.visitDate ? ` • 📅 ${new Date(`${site.visitDate}T00:00:00`).toLocaleDateString('en-IN')}` : ''}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ textAlign: 'right', marginRight: '6px' }}>
                        <div style={{ fontSize: '10px', color: '#64748B', fontWeight: 700 }}>PURCHASED VALUE</div>
                        <div style={{ fontSize: '15px', fontWeight: 900, color: '#064D3D' }}>
                          ₹{details.totalPurchasedAmount.toLocaleString('en-IN')}
                        </div>
                      </div>
                      <Button variant="outlined" size="sm" icon={<Edit3 size={13} />} onClick={() => onEditSite(site)} type="button">
                        Edit
                      </Button>
                      <Button variant="danger" size="sm" icon={<Trash2 size={13} />} onClick={() => onDeleteSite(site)} type="button">
                        Delete
                      </Button>
                    </div>
                  </div>

                  {/* Two Columns: Confirmed Requirements vs Actually Purchased */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
                    <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#FFFBEB', border: '1px solid #FDE68A' }}>
                      <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#92400E', marginBottom: '6px' }}>
                        Confirmed Requirements at That Time
                      </div>
                      {site.confirmedSummary && (
                        <div style={{ fontSize: '12px', color: '#78350F', marginBottom: '6px' }}>{site.confirmedSummary}</div>
                      )}
                      {site.requirements && site.requirements.length > 0 ? (
                        <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12px', color: '#334155' }}>
                          {site.requirements.map(r => (
                            <li key={r.id}>
                              <strong>{r.itemName}</strong>
                              {r.specification ? ` (${r.specification})` : ''} — {r.quantity} {r.unit || 'pcs'}
                              {r.confirmed ? ' ✓' : ' (Pending)'}
                            </li>
                          ))}
                        </ul>
                      ) : !site.confirmedSummary ? (
                        <div style={{ fontSize: '11.5px', color: '#94A3B8' }}>No requirement list added.</div>
                      ) : null}
                    </div>

                    <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#ECFDF5', border: '1px solid #A7F3D0' }}>
                      <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#065F46', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <CheckCircle2 size={13} /> Actually Purchased / Products Sold ({details.productsList.length} lines)
                      </div>
                      {details.productsList.length > 0 ? (
                        <div style={{ maxHeight: '140px', overflowY: 'auto', fontSize: '12px' }}>
                          {details.productsList.map((p, i) => (
                            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0', borderBottom: '1px dashed #D1FAE5' }}>
                              <span>
                                <strong>{p.name}</strong> ({p.qty} {p.unit}) <span style={{ fontSize: '10.5px', color: '#047857' }}>[{p.source}]</span>
                              </span>
                              <strong>₹{p.amount.toLocaleString('en-IN')}</strong>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: '11.5px', color: '#64748B' }}>No invoices or purchases linked yet. Click Edit to link invoices.</div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
};
