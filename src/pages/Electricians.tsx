import React, { useState, useEffect } from 'react';
import {
  UserPlus,
  Users,
  Printer,
  MessageCircle,
  Edit3,
  Trash2,
  Building2,
  Plus,
  Wrench,
  CheckCircle2,
  IndianRupee,
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Table, type TableColumn } from '../components/ui/Table';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { dataService } from '../services/dataService';
import type { Electrician, ElectricianSite, Product, Sale } from '../types';
import { ElectricianCrudModal } from '../crud/ElectricianCrudModal';
import { ElectricianSiteModal } from '../crud/ElectricianSiteModal';
import { ElectricianDetailsModal } from '../crud/ElectricianDetailsModal';
import { ElectricianFormPrint } from '../components/electricians/ElectricianFormPrint';
import { WhatsAppComposeModal, type WhatsAppRecipient } from '../crud/WhatsAppComposeModal';
import { buildElectricianWelcomeMessage, getStoreContactInfo } from '../utils/whatsapp';

export const Electricians: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'manage' | 'print_form'>('manage');
  const [electricians, setElectricians] = useState<Electrician[]>([]);
  const [sites, setSites] = useState<ElectricianSite[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isElecModalOpen, setIsElecModalOpen] = useState(false);
  const [elecToEdit, setElecToEdit] = useState<Electrician | null>(null);

  const [isSiteModalOpen, setIsSiteModalOpen] = useState(false);
  const [siteToEdit, setSiteToEdit] = useState<ElectricianSite | null>(null);
  const [defaultElecIdForSite, setDefaultElecIdForSite] = useState<string | undefined>(undefined);

  const [selectedElecForDetails, setSelectedElecForDetails] = useState<Electrician | null>(null);

  // WhatsApp Compose Modal (Single Welcome / Group Broadcast)
  const [waState, setWaState] = useState<{
    isOpen: boolean;
    title: string;
    subtitle: string;
    recipients: WhatsAppRecipient[];
    initialMessage: string;
    allowMultiSelect: boolean;
    category: 'welcome' | 'electrician_group';
  } | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({ isOpen: false, title: '', message: '' });

  // Safe cascade-delete dialog when electrician has attached sites / linked invoices
  const [elecToDelete, setElecToDelete] = useState<Electrician | null>(null);
  const [deleteAttachedSites, setDeleteAttachedSites] = useState(true);
  const [deleteLinkedInvoices, setDeleteLinkedInvoices] = useState(false);
  const [restoreStockOnDelete, setRestoreStockOnDelete] = useState(true);
  const [deletingElec, setDeletingElec] = useState(false);

  const loadData = async (forceRefresh = false) => {
    const [eList, sList, pList, salesList] = await Promise.all([
      dataService.getElectricians(forceRefresh),
      dataService.getElectricianSites(forceRefresh),
      dataService.getProducts(forceRefresh),
      dataService.getSales(forceRefresh),
    ]);
    setElectricians(eList);
    setSites(sList);
    setProducts(pList);
    setSales(salesList);
  };

  useEffect(() => {
    loadData(false);
  }, []);

  const getElectricianStats = (elecId: string) => {
    const mySites = sites.filter(s => s.electricianId === elecId);
    const completedCount = mySites.filter(s => s.status === 'Completed').length;
    let totalPurchasedAmount = 0;
    mySites.forEach(site => {
      const invSum = sales
        .filter(s => (site.linkedSaleIds || []).includes(s.id))
        .reduce((acc, s) => acc + (s.grandTotal || 0), 0);
      const manSum = (site.manualPurchasedItems || []).reduce((acc, m) => acc + (m.amount || 0), 0);
      totalPurchasedAmount += invSum + manSum;
    });
    return { totalSites: mySites.length, completedCount, totalPurchasedAmount };
  };

  const openWelcomeWhatsApp = (elec: Electrician) => {
    setWaState({
      isOpen: true,
      title: `Send Welcome WhatsApp • ${elec.name}`,
      subtitle: `Mobile: ${elec.phone}`,
      recipients: [{ id: elec.id, name: elec.name, phone: elec.phone }],
      initialMessage: buildElectricianWelcomeMessage(elec.name),
      allowMultiSelect: false,
      category: 'welcome',
    });
  };

  const openGroupWhatsApp = () => {
    const store = getStoreContactInfo();
    setWaState({
      isOpen: true,
      title: 'Group WhatsApp Message to Electricians',
      subtitle: 'Select specific or all electricians, edit message, and save reusable templates',
      recipients: electricians.map(e => ({ id: e.id, name: e.name, phone: e.phone })),
      initialMessage: `Namaste {name} ji,\n\nGreetings from *${store.name}*! New lighting stock & special electrician rates are now available at our showroom.\n\nVisit or call ${store.phone} for your upcoming sites.\n— *${store.name}*`,
      allowMultiSelect: true,
      category: 'electrician_group',
    });
  };

  const handleDeleteElectrician = (elec: Electrician) => {
    const attachedSites = sites.filter(s => s.electricianId === elec.id);
    if (attachedSites.length > 0) {
      setDeleteAttachedSites(true);
      setDeleteLinkedInvoices(false);
      setRestoreStockOnDelete(true);
      setElecToDelete(elec);
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: `Delete Electrician "${elec.name}"?`,
      message: `Remove ${elec.name} from the electrician directory?`,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        await dataService.deleteElectrician(elec.id);
        await loadData();
      },
    });
  };

  const handleConfirmCascadeDelete = async () => {
    if (!elecToDelete || !deleteAttachedSites) return;
    setDeletingElec(true);
    try {
      const attachedSites = sites.filter(s => s.electricianId === elecToDelete.id);
      const linkedSaleIds = Array.from(
        new Set(attachedSites.flatMap(s => s.linkedSaleIds || []))
      );

      if (deleteLinkedInvoices && linkedSaleIds.length > 0) {
        for (const sid of linkedSaleIds) {
          const exists = sales.some(s => s.id === sid);
          if (exists) {
            await dataService.deleteSale(sid, restoreStockOnDelete);
          }
        }
      }

      for (const site of attachedSites) {
        await dataService.deleteElectricianSite(site.id);
      }

      await dataService.deleteElectrician(elecToDelete.id);
      setElecToDelete(null);
      if (selectedElecForDetails?.id === elecToDelete.id) {
        setSelectedElecForDetails(null);
      }
      await loadData(true);
    } finally {
      setDeletingElec(false);
    }
  };

  const handleDeleteSite = (site: ElectricianSite) => {
    setConfirmDialog({
      isOpen: true,
      title: `Delete Site "${site.siteName}"?`,
      message: `Delete site record "${site.siteName}" for ${site.electricianName}?`,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        await dataService.deleteElectricianSite(site.id);
        await loadData();
      },
    });
  };

  const filteredElectricians = electricians.filter(e => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      e.name.toLowerCase().includes(q) ||
      e.phone.toLowerCase().includes(q) ||
      (e.address && e.address.toLowerCase().includes(q)) ||
      (e.area && e.area.toLowerCase().includes(q))
    );
  });

  const activeElecIds = new Set(electricians.map(e => e.id));
  const validSites = sites.filter(s => activeElecIds.has(s.electricianId));
  const totalSitesCount = validSites.length;
  const totalCompletedSitesCount = validSites.filter(s => s.status === 'Completed').length;
  const totalBusinessAmount = electricians.reduce(
    (sum, e) => sum + getElectricianStats(e.id).totalPurchasedAmount,
    0
  );

  const columns: TableColumn<Electrician>[] = [
    {
      header: 'Electrician Name',
      accessor: (e) => (
        <div>
          <button
            type="button"
            onClick={() => setSelectedElecForDetails(e)}
            style={{
              border: 'none',
              background: 'none',
              padding: 0,
              cursor: 'pointer',
              fontWeight: 800,
              fontSize: '13.5px',
              color: 'var(--color-primary-800)',
              textDecoration: 'underline',
              textAlign: 'left',
            }}
            title="Click to view all sites, confirmed requirements & total product amount"
          >
            {e.name}
          </button>
          {e.area && (
            <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)', marginTop: '2px' }}>
              Zone: {e.area}
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Mobile & DOB',
      accessor: (e) => (
        <div>
          <div style={{ fontWeight: 700, fontSize: '12.5px' }}>{e.phone}</div>
          <div style={{ fontSize: '11px', color: 'var(--color-neutral-500)' }}>
            DOB: {e.dob ? new Date(`${e.dob}T00:00:00`).toLocaleDateString('en-IN') : '—'}
          </div>
        </div>
      ),
    },
    {
      header: 'Address',
      accessor: (e) => (
        <span style={{ fontSize: '12px', color: 'var(--color-neutral-700)' }}>
          {e.address || '—'}
        </span>
      ),
    },
    {
      header: 'Sites Provided / Done',
      align: 'center',
      accessor: (e) => {
        const st = getElectricianStats(e.id);
        return (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Badge variant="primary" size="sm">{st.totalSites} Sites</Badge>
            <Badge variant="success" size="sm">{st.completedCount} Done</Badge>
          </div>
        );
      },
    },
    {
      header: 'Purchased Value',
      align: 'right',
      accessor: (e) => {
        const st = getElectricianStats(e.id);
        return (
          <span style={{ fontWeight: 800, fontSize: '13.5px', color: 'var(--color-primary-800)' }}>
            ₹{st.totalPurchasedAmount.toLocaleString('en-IN')}
          </span>
        );
      },
    },
    {
      header: 'Actions',
      align: 'right',
      accessor: (e) => (
        <div
          onClick={(ev) => ev.stopPropagation()}
          style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '6px' }}
        >
          <Button
            variant="secondary"
            size="sm"
            icon={<MessageCircle size={13} />}
            onClick={() => openWelcomeWhatsApp(e)}
            title="Send WhatsApp / Welcome message"
          >
            WhatsApp
          </Button>
          <Button
            variant="outlined"
            size="sm"
            icon={<Plus size={13} />}
            onClick={() => {
              setSiteToEdit(null);
              setDefaultElecIdForSite(e.id);
              setIsSiteModalOpen(true);
            }}
            title="Add Site / Requirements for this Electrician"
          >
            Site
          </Button>
          <Button
            variant="outlined"
            size="sm"
            icon={<Edit3 size={13} />}
            onClick={() => {
              setElecToEdit(e);
              setIsElecModalOpen(true);
            }}
          >
            Edit
          </Button>
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 size={13} />}
            onClick={() => handleDeleteElectrician(e)}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="no-print">
        <Header
          title="Electricians & Site Management"
          subtitle="Manage electrician partners, sites, confirmed requirements, WhatsApp outreach & printable site forms"
          quickActionLabel="Add Electrician"
          onQuickAction={() => {
            setElecToEdit(null);
            setIsElecModalOpen(true);
          }}
          onSearch={setSearchQuery}
        />
      </div>

      {/* Mode Switcher Tabs */}
      <div className="no-print" style={{ padding: '16px 28px 0 28px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setActiveTab('manage')}
          style={{
            padding: '8px 20px',
            borderRadius: '9999px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            backgroundColor: activeTab === 'manage' ? 'var(--color-primary-800)' : '#FFFFFF',
            color: activeTab === 'manage' ? '#FFFFFF' : 'var(--color-neutral-700)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Wrench size={15} />
          <span>Electrician Management ({electricians.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('print_form')}
          style={{
            padding: '8px 20px',
            borderRadius: '9999px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            backgroundColor: activeTab === 'print_form' ? 'var(--color-primary-800)' : '#FFFFFF',
            color: activeTab === 'print_form' ? '#FFFFFF' : 'var(--color-neutral-700)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Printer size={15} />
          <span>Printable Site &amp; Requirement Form</span>
        </button>
      </div>

      <div style={{ padding: '20px 28px 36px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {activeTab === 'manage' ? (
          <>
            {/* KPI Strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #064D3D', borderRadius: '10px', padding: '14px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Users size={14} /> TOTAL ELECTRICIANS
                </div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#064D3D', marginTop: '4px' }}>{electricians.length}</div>
              </div>
              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #0369A1', borderRadius: '10px', padding: '14px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Building2 size={14} /> SITES PROVIDED
                </div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#0369A1', marginTop: '4px' }}>{totalSitesCount}</div>
              </div>
              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #16A34A', borderRadius: '10px', padding: '14px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={14} /> SITES COMPLETED
                </div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#16A34A', marginTop: '4px' }}>{totalCompletedSitesCount}</div>
              </div>
              <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #D97706', borderRadius: '10px', padding: '14px 16px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <IndianRupee size={14} /> PRODUCT SALES COMPLETED
                </div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#B45309', marginTop: '4px' }}>
                  ₹{totalBusinessAmount.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Action Toolbar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>
                Click anywhere on an <strong>Electrician row</strong> to open their complete sites, confirmed requirements &amp; purchased product summary.
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<MessageCircle size={15} />}
                  onClick={openGroupWhatsApp}
                  disabled={electricians.length === 0}
                >
                  Group WhatsApp &amp; Templates
                </Button>
                <Button
                  variant="outlined"
                  size="sm"
                  icon={<Building2 size={15} />}
                  onClick={() => {
                    setSiteToEdit(null);
                    setDefaultElecIdForSite(electricians[0]?.id);
                    setIsSiteModalOpen(true);
                  }}
                  disabled={electricians.length === 0}
                >
                  Log Site / Requirements
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<UserPlus size={15} />}
                  onClick={() => {
                    setElecToEdit(null);
                    setIsElecModalOpen(true);
                  }}
                >
                  Add Electrician
                </Button>
              </div>
            </div>

            <Table
              columns={columns}
              data={filteredElectricians}
              keyExtractor={(e) => e.id}
              onRowClick={(e) => setSelectedElecForDetails(e)}
              emptyMessage="No electricians added yet. Click 'Add Electrician' to add your first partner."
            />
          </>
        ) : (
          <ElectricianFormPrint electricians={electricians} />
        )}
      </div>

      {/* Add / Edit Electrician Modal */}
      <ElectricianCrudModal
        isOpen={isElecModalOpen}
        onClose={() => {
          setIsElecModalOpen(false);
          setElecToEdit(null);
        }}
        electricianToEdit={elecToEdit}
        onSuccess={async (saved, sendWelcome) => {
          await loadData();
          if (sendWelcome) {
            openWelcomeWhatsApp(saved);
          }
        }}
      />

      {/* Add / Edit Site & Requirements Modal */}
      <ElectricianSiteModal
        isOpen={isSiteModalOpen}
        onClose={() => {
          setIsSiteModalOpen(false);
          setSiteToEdit(null);
        }}
        electricians={electricians}
        products={products}
        sales={sales}
        defaultElectricianId={defaultElecIdForSite}
        siteToEdit={siteToEdit}
        onSuccess={loadData}
      />

      {/* Complete Electrician Profile Modal */}
      <ElectricianDetailsModal
        isOpen={!!selectedElecForDetails}
        onClose={() => setSelectedElecForDetails(null)}
        electrician={
          selectedElecForDetails
            ? electricians.find(e => e.id === selectedElecForDetails.id) || selectedElecForDetails
            : null
        }
        sites={sites}
        sales={sales}
        onEditElectrician={(elec) => {
          setElecToEdit(elec);
          setIsElecModalOpen(true);
        }}
        onSendWhatsApp={(elec) => openWelcomeWhatsApp(elec)}
        onAddSite={(elec) => {
          setSiteToEdit(null);
          setDefaultElecIdForSite(elec.id);
          setIsSiteModalOpen(true);
        }}
        onEditSite={(site) => {
          setSiteToEdit(site);
          setIsSiteModalOpen(true);
        }}
        onDeleteSite={handleDeleteSite}
      />

      {/* WhatsApp Compose / Group Messaging Modal */}
      {waState && (
        <WhatsAppComposeModal
          isOpen={waState.isOpen}
          onClose={() => setWaState(null)}
          title={waState.title}
          subtitle={waState.subtitle}
          recipients={waState.recipients}
          initialMessage={waState.initialMessage}
          allowMultiSelect={waState.allowMultiSelect}
          templateCategory={waState.category}
        />
      )}

      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        variant="danger"
        confirmText="Delete"
      />

      {elecToDelete && (() => {
        const attachedSites = sites.filter(s => s.electricianId === elecToDelete.id);
        const linkedSaleIds = Array.from(new Set(attachedSites.flatMap(s => s.linkedSaleIds || [])));
        const linkedSalesList = sales.filter(s => linkedSaleIds.includes(s.id));

        return (
          <Modal
            isOpen={!!elecToDelete}
            onClose={() => setElecToDelete(null)}
            title={`Cannot Delete "${elecToDelete.name}" Alone`}
            subtitle={`${attachedSites.length} site record(s) are currently attached to this electrician`}
            maxWidth="560px"
            footer={
              <>
                <Button variant="outlined" onClick={() => setElecToDelete(null)} type="button">
                  Cancel (Keep Data)
                </Button>
                <Button
                  variant="danger"
                  onClick={handleConfirmCascadeDelete}
                  isLoading={deletingElec}
                  disabled={!deleteAttachedSites}
                  type="button"
                >
                  Delete Selected &amp; Electrician
                </Button>
              </>
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
              <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: '#FFFBEB', border: '1px solid #FCD34D', color: '#92400E', fontWeight: 600 }}>
                To avoid orphaned site records, you must either keep this electrician or choose to delete their attached sites below.
              </div>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', backgroundColor: '#FFFFFF', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={deleteAttachedSites}
                  onChange={(e) => setDeleteAttachedSites(e.target.checked)}
                  style={{ marginTop: '3px' }}
                />
                <div>
                  <div style={{ fontWeight: 800, color: '#0F172A' }}>
                    Delete all {attachedSites.length} attached Site record(s)
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>
                    Sites: {attachedSites.map(s => s.siteName).join(', ')} (required to delete electrician)
                  </div>
                </div>
              </label>

              {linkedSalesList.length > 0 && (
                <div style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid #FECACA', backgroundColor: '#FEF2F2', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={deleteLinkedInvoices}
                      onChange={(e) => setDeleteLinkedInvoices(e.target.checked)}
                      style={{ marginTop: '3px' }}
                    />
                    <div>
                      <div style={{ fontWeight: 800, color: '#991B1B' }}>
                        Also delete {linkedSalesList.length} connected Sales Invoice(s)
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#7F1D1D', marginTop: '2px' }}>
                        Invoices: {linkedSalesList.map(s => `${s.invoiceNumber} (₹${s.grandTotal.toLocaleString('en-IN')})`).join(', ')}
                      </div>
                    </div>
                  </label>

                  {deleteLinkedInvoices && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingLeft: '22px', fontSize: '12px', fontWeight: 700, color: '#065F46', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={restoreStockOnDelete}
                        onChange={(e) => setRestoreStockOnDelete(e.target.checked)}
                      />
                      Safely restore inventory stock &amp; reverse customer balance for deleted invoices (Recommended)
                    </label>
                  )}
                </div>
              )}
            </div>
          </Modal>
        );
      })()}
    </>
  );
};

export default Electricians;
