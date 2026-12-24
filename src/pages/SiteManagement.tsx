import React, { useState, useEffect, useMemo } from 'react';
import {
  MapPin,
  Plus,
  Calendar,
  Phone,
  MessageCircle,
  Edit3,
  Trash2,
  CheckCircle2,
  RotateCcw,
  User,
  Wrench,
  Clock,
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { dataService } from '../services/dataService';
import type { ManagedSite } from '../types';
import { ManagedSiteModal } from '../crud/ManagedSiteModal';
import { WhatsAppComposeModal, type WhatsAppRecipient } from '../crud/WhatsAppComposeModal';

interface UrgencyStyle {
  days: number;
  label: string;
  cardBg: string;
  borderColor: string;
  leftAccentColor: string;
  borderWidth: string;
  badgeBg: string;
  badgeColor: string;
  isUrgent: boolean;
}

function getDaysUntil(siteDate: string): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(`${siteDate}T00:00:00`).getTime();
  if (isNaN(target)) return 9999;
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function getSiteUrgency(site: ManagedSite): UrgencyStyle {
  const days = getDaysUntil(site.siteDate);
  if (site.status === 'Completed') {
    return {
      days,
      label: 'Completed',
      cardBg: '#F0FDF4',
      borderColor: '#BBF7D0',
      leftAccentColor: '#16A34A',
      borderWidth: '1px',
      badgeBg: '#DCFCE7',
      badgeColor: '#166534',
      isUrgent: false,
    };
  }
  if (days < 0) {
    const overdueDays = Math.abs(days);
    return {
      days,
      label: `Overdue (${overdueDays}d ago)`,
      cardBg: '#FEF2F2',
      borderColor: '#FCA5A5',
      leftAccentColor: '#DC2626',
      borderWidth: '1.5px',
      badgeBg: '#DC2626',
      badgeColor: '#FFFFFF',
      isUrgent: true,
    };
  }
  if (days === 0) {
    return {
      days,
      label: 'TODAY • Urgent',
      cardBg: '#FEE2E2',
      borderColor: '#DC2626',
      leftAccentColor: '#B91C1C',
      borderWidth: '2px',
      badgeBg: '#B91C1C',
      badgeColor: '#FFFFFF',
      isUrgent: true,
    };
  }
  if (days === 1) {
    return {
      days,
      label: 'Tomorrow • 1d left',
      cardBg: '#FFEDD5',
      borderColor: '#FB923C',
      leftAccentColor: '#EA580C',
      borderWidth: '2px',
      badgeBg: '#EA580C',
      badgeColor: '#FFFFFF',
      isUrgent: true,
    };
  }
  if (days <= 3) {
    return {
      days,
      label: `In ${days} days • Closing Soon`,
      cardBg: '#FFFBEB',
      borderColor: '#FCD34D',
      leftAccentColor: '#D97706',
      borderWidth: '1.5px',
      badgeBg: '#FEF3C7',
      badgeColor: '#B45309',
      isUrgent: true,
    };
  }
  if (days <= 7) {
    return {
      days,
      label: `In ${days} days • This Week`,
      cardBg: '#FEFCE8',
      borderColor: '#FDE047',
      leftAccentColor: '#CA8A04',
      borderWidth: '1.5px',
      badgeBg: '#FEF9C3',
      badgeColor: '#854D0E',
      isUrgent: false,
    };
  }
  return {
    days,
    label: `In ${days} days`,
    cardBg: '#FFFFFF',
    borderColor: '#CBD5E1',
    leftAccentColor: '#064D3D',
    borderWidth: '1px',
    badgeBg: '#F1F5F9',
    badgeColor: '#475569',
    isUrgent: false,
  };
}

export const SiteManagement: React.FC = () => {
  const [sites, setSites] = useState<ManagedSite[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'CLOSING' | 'ACTIVE' | 'COMPLETED'>('ALL');

  const [isSiteModalOpen, setIsSiteModalOpen] = useState(false);
  const [siteToEdit, setSiteToEdit] = useState<ManagedSite | null>(null);

  const [whatsAppTarget, setWhatsAppTarget] = useState<{
    title: string;
    subtitle: string;
    recipients: WhatsAppRecipient[];
    message: string;
  } | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({ isOpen: false, title: '', message: '' });

  const loadData = async (forceRefresh = false) => {
    const list = await dataService.getManagedSites(forceRefresh);
    setSites(list);
  };

  useEffect(() => {
    void loadData(false);
  }, []);

  // Always rank active sites nearest-date-first at top; Completed sites below
  const sortedSites = useMemo(() => {
    return [...sites].sort((a, b) => {
      const aDone = a.status === 'Completed';
      const bDone = b.status === 'Completed';
      if (aDone !== bDone) return aDone ? 1 : -1;
      if (!aDone && !bDone) {
        const cmp = (a.siteDate || '9999-99-99').localeCompare(b.siteDate || '9999-99-99');
        if (cmp !== 0) return cmp;
      } else {
        const cmp = (b.siteDate || '').localeCompare(a.siteDate || '');
        if (cmp !== 0) return cmp;
      }
      return (a.siteName || '').localeCompare(b.siteName || '');
    });
  }, [sites]);

  const filteredSites = useMemo(() => {
    return sortedSites.filter((s) => {
      const days = getDaysUntil(s.siteDate);
      if (filterMode === 'CLOSING' && (s.status === 'Completed' || days > 3)) return false;
      if (filterMode === 'ACTIVE' && s.status === 'Completed') return false;
      if (filterMode === 'COMPLETED' && s.status !== 'Completed') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          s.siteName.toLowerCase().includes(q) ||
          s.clientName.toLowerCase().includes(q) ||
          (s.clientPhone || '').toLowerCase().includes(q) ||
          (s.electricianPhone || '').toLowerCase().includes(q) ||
          (s.siteAddress || '').toLowerCase().includes(q) ||
          (s.notes || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [sortedSites, filterMode, searchQuery]);

  const activeSites = sites.filter(s => s.status !== 'Completed');
  const urgentTodayCount = activeSites.filter(s => getDaysUntil(s.siteDate) <= 0).length;
  const closingSoonCount = activeSites.filter(s => {
    const d = getDaysUntil(s.siteDate);
    return d >= 0 && d <= 3;
  }).length;
  const completedCount = sites.filter(s => s.status === 'Completed').length;

  const openWhatsApp = (site: ManagedSite, role: 'client' | 'electrician') => {
    const phone = role === 'client' ? site.clientPhone : site.electricianPhone;
    if (!phone) return;
    const dateFormatted = new Date(`${site.siteDate}T00:00:00`).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const recipientName = role === 'client' ? site.clientName : `Electrician (${site.siteName})`;
    const defaultMsg =
      role === 'client'
        ? `Hello ${site.clientName} ji,\nReminder from *Garhwal Lights* regarding site *${site.siteName}* scheduled for *${dateFormatted}*${site.siteAddress ? ` (${site.siteAddress})` : ''}.\nPlease let us know if you need any assistance or lighting dispatch updates.`
        : `Namaste,\nUpdate from *Garhwal Lights* for site *${site.siteName}* (Client: ${site.clientName}, Date: *${dateFormatted}*${site.siteAddress ? `, Location: ${site.siteAddress}` : ''}). Please confirm site readiness.`;

    setWhatsAppTarget({
      title: `WhatsApp ${role === 'client' ? 'Client' : 'Electrician'}`,
      subtitle: `${recipientName} • ${phone}`,
      recipients: [{ id: `${site.id}_${role}`, name: recipientName, phone }],
      message: defaultMsg,
    });
  };

  const handleToggleComplete = async (site: ManagedSite) => {
    const nextStatus = site.status === 'Completed' ? 'Upcoming' : 'Completed';
    await dataService.updateManagedSite(site.id, { status: nextStatus });
    await loadData();
  };

  const handleDelete = (site: ManagedSite) => {
    setConfirmDialog({
      isOpen: true,
      title: `Delete Site "${site.siteName}"?`,
      message: `Remove site "${site.siteName}" (Client: ${site.clientName}) from Site Management?`,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        await dataService.deleteManagedSite(site.id);
        await loadData();
      },
    });
  };

  return (
    <>
      <Header
        title="Site Management"
        subtitle="Track upcoming sites, client contacts & standalone electrician numbers — nearest date ranked at top"
        quickActionLabel="Add Site"
        onQuickAction={() => {
          setSiteToEdit(null);
          setIsSiteModalOpen(true);
        }}
        onSearch={setSearchQuery}
      />

      <div style={{ padding: '20px 28px 36px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {/* KPI Strip */}
        <div
          className="kpi-cards-grid"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}
        >
          <div className="kpi-stat-card" style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #064D3D', borderRadius: '10px', padding: '14px 16px' }}>
            <div className="kpi-stat-label" style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>ACTIVE SITES</div>
            <div className="kpi-stat-value" style={{ fontSize: '22px', fontWeight: 900, color: '#064D3D', marginTop: '4px' }}>
              {activeSites.length}
            </div>
          </div>

          <div className="kpi-stat-card" style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #DC2626', borderRadius: '10px', padding: '14px 16px' }}>
            <div className="kpi-stat-label" style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>DUE TODAY / OVERDUE</div>
            <div className="kpi-stat-value" style={{ fontSize: '22px', fontWeight: 900, color: '#DC2626', marginTop: '4px' }}>
              {urgentTodayCount}
            </div>
          </div>

          <div className="kpi-stat-card" style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #D97706', borderRadius: '10px', padding: '14px 16px' }}>
            <div className="kpi-stat-label" style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>CLOSING IN ≤ 3 DAYS</div>
            <div className="kpi-stat-value" style={{ fontSize: '22px', fontWeight: 900, color: '#D97706', marginTop: '4px' }}>
              {closingSoonCount}
            </div>
          </div>

          <div className="kpi-stat-card" style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #16A34A', borderRadius: '10px', padding: '14px 16px' }}>
            <div className="kpi-stat-label" style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>COMPLETED SITES</div>
            <div className="kpi-stat-value" style={{ fontSize: '22px', fontWeight: 900, color: '#16A34A', marginTop: '4px' }}>
              {completedCount}
            </div>
          </div>
        </div>

        {/* Filter Pills & Add Button */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { id: 'ALL', label: `All Sites (${sites.length})` },
              { id: 'CLOSING', label: `Urgent & ≤ 3 Days (${activeSites.filter(s => getDaysUntil(s.siteDate) <= 3).length})` },
              { id: 'ACTIVE', label: `Active (${activeSites.length})` },
              { id: 'COMPLETED', label: `Completed (${completedCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id as typeof filterMode)}
                style={{
                  padding: '7px 14px',
                  borderRadius: '9999px',
                  border: filterMode === f.id ? '1.5px solid #064D3D' : '1px solid #CBD5E1',
                  backgroundColor: filterMode === f.id ? '#064D3D' : '#FFFFFF',
                  color: filterMode === f.id ? '#FFFFFF' : '#334155',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="sm"
            icon={<Plus size={15} />}
            onClick={() => {
              setSiteToEdit(null);
              setIsSiteModalOpen(true);
            }}
          >
            Add Site
          </Button>
        </div>

        {/* Site Cards Sorted by Nearest Date */}
        {filteredSites.length === 0 ? (
          <div
            style={{
              backgroundColor: '#FFFFFF',
              border: '1px dashed #CBD5E1',
              borderRadius: '14px',
              padding: '36px 20px',
              textAlign: 'center',
              color: '#64748B',
              fontSize: '13.5px',
            }}
          >
            No sites found. Click <strong>Add Site</strong> to add a site with client &amp; electrician contact details.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {filteredSites.map((site, idx) => {
              const urgency = getSiteUrgency(site);
              const formattedDate = new Date(`${site.siteDate}T00:00:00`).toLocaleDateString('en-IN', {
                weekday: 'short',
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              });

              return (
                <div
                  key={site.id}
                  style={{
                    backgroundColor: urgency.cardBg,
                    border: `${urgency.borderWidth} solid ${urgency.borderColor}`,
                    borderLeft: `6px solid ${urgency.leftAccentColor}`,
                    borderRadius: '12px',
                    padding: '15px 18px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    boxShadow: urgency.isUrgent
                      ? '0 4px 14px rgba(220, 38, 38, 0.10)'
                      : '0 1px 3px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  {/* Top Row: Rank + Site Name + Countdown Badge */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 800,
                            color: '#64748B',
                            backgroundColor: 'rgba(255,255,255,0.85)',
                            border: '1px solid #CBD5E1',
                            padding: '2px 7px',
                            borderRadius: '9999px',
                          }}
                        >
                          #{idx + 1}
                        </span>
                        <span style={{ fontSize: '16px', fontWeight: 900, color: '#0F172A' }}>
                          {site.siteName}
                        </span>
                        <Badge
                          variant={
                            site.status === 'Completed'
                              ? 'success'
                              : site.status === 'In Progress'
                              ? 'warning'
                              : 'primary'
                          }
                          size="sm"
                        >
                          {site.status}
                        </Badge>
                      </div>

                      {site.siteAddress && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12.5px', color: '#475569', marginTop: '4px' }}>
                          <MapPin size={13} color="#64748B" style={{ flexShrink: 0 }} />
                          <span>{site.siteAddress}</span>
                        </div>
                      )}
                    </div>

                    {/* Site Date & Proximity Countdown Pill */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', flexShrink: 0 }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '4px 10px',
                          borderRadius: '9999px',
                          backgroundColor: urgency.badgeBg,
                          color: urgency.badgeColor,
                          fontSize: '11.5px',
                          fontWeight: 800,
                        }}
                      >
                        <Clock size={12} />
                        <span>{urgency.label}</span>
                      </span>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                        <Calendar size={13} />
                        <span>{formattedDate}</span>
                      </div>
                    </div>
                  </div>

                  {/* Middle Row: Client Info & Standalone Electrician Number */}
                  <div
                    className="responsive-two-col"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '12px',
                    }}
                  >
                    {/* Client Box */}
                    <div
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.85)',
                        border: '1px solid rgba(148, 163, 184, 0.4)',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
                          Client Information
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px', fontWeight: 800, fontSize: '13.5px', color: '#0F172A' }}>
                          <User size={14} color="#064D3D" />
                          <span>{site.clientName}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#334155', marginTop: '2px', fontWeight: 600 }}>
                          <Phone size={12} color="#64748B" />
                          <span>{site.clientPhone || 'No mobile number'}</span>
                        </div>
                      </div>

                      {site.clientPhone && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon={<MessageCircle size={13} />}
                          onClick={() => openWhatsApp(site, 'client')}
                        >
                          WhatsApp Client
                        </Button>
                      )}
                    </div>

                    {/* Standalone Electrician Number Box */}
                    <div
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.85)',
                        border: '1px solid rgba(148, 163, 184, 0.4)',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
                          Electrician Mobile (Standalone)
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', fontWeight: 700, fontSize: '13px', color: site.electricianPhone ? '#0F172A' : '#94A3B8' }}>
                          <Wrench size={14} color="#B45309" />
                          <span>{site.electricianPhone || 'Not provided'}</span>
                        </div>
                      </div>

                      {site.electricianPhone && (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<MessageCircle size={13} />}
                          onClick={() => openWhatsApp(site, 'electrician')}
                        >
                          WhatsApp Elec.
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Notes & Footer Actions */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', paddingTop: '2px' }}>
                    <div style={{ fontSize: '12px', color: '#475569', flex: '1 1 200px' }}>
                      {site.notes ? (
                        <span><strong>Notes:</strong> {site.notes}</span>
                      ) : (
                        <span style={{ color: '#94A3B8' }}>No remarks added</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <Button
                        variant={site.status === 'Completed' ? 'outlined' : 'primary'}
                        size="sm"
                        icon={site.status === 'Completed' ? <RotateCcw size={13} /> : <CheckCircle2 size={13} />}
                        onClick={() => void handleToggleComplete(site)}
                      >
                        {site.status === 'Completed' ? 'Reopen' : 'Mark Done'}
                      </Button>
                      <Button
                        variant="outlined"
                        size="sm"
                        icon={<Edit3 size={13} />}
                        onClick={() => {
                          setSiteToEdit(site);
                          setIsSiteModalOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        icon={<Trash2 size={13} />}
                        onClick={() => handleDelete(site)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ManagedSiteModal
        isOpen={isSiteModalOpen}
        onClose={() => {
          setIsSiteModalOpen(false);
          setSiteToEdit(null);
        }}
        siteToEdit={siteToEdit}
        onSuccess={() => void loadData()}
      />

      {whatsAppTarget && (
        <WhatsAppComposeModal
          isOpen={!!whatsAppTarget}
          onClose={() => setWhatsAppTarget(null)}
          title={whatsAppTarget.title}
          subtitle={whatsAppTarget.subtitle}
          recipients={whatsAppTarget.recipients}
          initialMessage={whatsAppTarget.message}
          templateCategory="general"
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
    </>
  );
};

export default SiteManagement;
