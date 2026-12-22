import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  RefreshCw,
  ShieldAlert,
  Laptop,
  Trash2,
  ArrowUpDown,
  Bug,
  Search,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { dataService } from '../services/dataService';
import {
  auditService,
  type ActivityLogRecord,
  type CrashReportRecord,
  type DeviceRecord,
  type FailedLoginRecord,
} from '../services/auditService';
import type { StockMovement } from '../types';

type DevTab = 'failed_logins' | 'devices' | 'deleted_items' | 'stock_movements' | 'crashes';

const formatTimestamp = (iso: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

export const DeveloperConsole: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<DevTab>('failed_logins');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [revealPasswords, setRevealPasswords] = useState(true);

  const [failedLogins, setFailedLogins] = useState<FailedLoginRecord[]>([]);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [crashReports, setCrashReports] = useState<CrashReportRecord[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('ALL');
  const [expandedCrashId, setExpandedCrashId] = useState<string | null>(null);

  const currentDeviceId = auditService.getDeviceId();

  const loadAll = async () => {
    setLoading(true);
    try {
      const [fl, devs, acts, mvts, crashes] = await Promise.all([
        auditService.getFailedLogins(),
        auditService.getDevices(),
        auditService.getActivityLogs(),
        dataService.getStockMovements(true),
        auditService.getCrashReports(),
      ]);
      setFailedLogins(fl);
      setDevices(devs);
      setActivityLogs(acts);
      setStockMovements(mvts);
      setCrashReports(crashes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const q = searchQuery.trim().toLowerCase();

  const filteredFailedLogins = failedLogins.filter(r =>
    !q ||
    r.username.toLowerCase().includes(q) ||
    r.attemptedPassword.toLowerCase().includes(q) ||
    r.deviceName.toLowerCase().includes(q) ||
    r.reason.toLowerCase().includes(q)
  );

  const filteredActivity = activityLogs.filter(a => {
    if (selectedDeviceId !== 'ALL' && a.deviceId !== selectedDeviceId) return false;
    if (!q) return true;
    return (
      a.action.toLowerCase().includes(q) ||
      a.entityType.toLowerCase().includes(q) ||
      a.entityLabel.toLowerCase().includes(q) ||
      (a.details || '').toLowerCase().includes(q) ||
      a.username.toLowerCase().includes(q) ||
      a.deviceName.toLowerCase().includes(q)
    );
  });

  const deletedItems = activityLogs.filter(a => {
    if (a.action !== 'DELETE' && a.action !== 'BULK_DELETE') return false;
    if (!q) return true;
    return (
      a.entityType.toLowerCase().includes(q) ||
      a.entityLabel.toLowerCase().includes(q) ||
      (a.details || '').toLowerCase().includes(q) ||
      a.username.toLowerCase().includes(q) ||
      a.deviceName.toLowerCase().includes(q)
    );
  });

  const filteredMovements = stockMovements.filter(m =>
    !q ||
    m.productName.toLowerCase().includes(q) ||
    m.type.toLowerCase().includes(q) ||
    m.reason.toLowerCase().includes(q) ||
    (m.referenceId || '').toLowerCase().includes(q)
  );

  const filteredCrashes = crashReports.filter(c =>
    !q ||
    c.deviceName.toLowerCase().includes(q) ||
    c.errorMessage.toLowerCase().includes(q) ||
    c.route.toLowerCase().includes(q) ||
    (c.username || '').toLowerCase().includes(q)
  );

  const tabs: { id: DevTab; label: string; count: number; icon: React.ReactNode }[] = [
    { id: 'failed_logins', label: 'Failed Logins', count: failedLogins.length, icon: <ShieldAlert size={14} /> },
    { id: 'devices', label: 'Devices & Activity', count: devices.length, icon: <Laptop size={14} /> },
    { id: 'deleted_items', label: 'Deleted Items History', count: deletedItems.length, icon: <Trash2 size={14} /> },
    { id: 'stock_movements', label: 'All Stock Movements', count: stockMovements.length, icon: <ArrowUpDown size={14} /> },
    { id: 'crashes', label: 'App Crash Reports', count: crashReports.length, icon: <Bug size={14} /> },
  ];

  return (
    <>
      <Header
        title="Developer Diagnostics & Security Audit Panel"
        subtitle="Failed login attempts & passwords, device detection & activity timeline, deletion history, stock audit & crash telemetry"
      />

      <div style={{ padding: '18px 28px 40px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Top Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            backgroundColor: '#0F172A',
            color: '#F8FAFC',
            padding: '12px 16px',
            borderRadius: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <Button
              variant="outlined"
              size="sm"
              icon={<ArrowLeft size={14} />}
              onClick={() => navigate('/settings')}
            >
              Back to Settings
            </Button>
            <div style={{ fontSize: '12px', color: '#94A3B8' }}>
              This PC ID: <code style={{ color: '#38BDF8', fontWeight: 700 }}>{currentDeviceId}</code>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                color="#94A3B8"
                style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter logs, passwords, devices, SKUs..."
                style={{
                  padding: '6px 12px 6px 30px',
                  borderRadius: '8px',
                  border: '1px solid #334155',
                  backgroundColor: '#1E293B',
                  color: '#F8FAFC',
                  fontSize: '12.5px',
                  minWidth: '250px',
                }}
              />
            </div>

            <Button
              variant="primary"
              size="sm"
              icon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} />}
              onClick={() => void loadAll()}
              isLoading={loading}
            >
              Refresh Telemetry
            </Button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px' }}>
          <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #DC2626', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>FAILED LOGINS</div>
            <div style={{ fontSize: '21px', fontWeight: 900, color: '#DC2626', marginTop: '2px' }}>{failedLogins.length}</div>
          </div>
          <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #0284C7', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>DETECTED DEVICES</div>
            <div style={{ fontSize: '21px', fontWeight: 900, color: '#0284C7', marginTop: '2px' }}>{devices.length}</div>
          </div>
          <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #D97706', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>DELETED ITEMS LOGGED</div>
            <div style={{ fontSize: '21px', fontWeight: 900, color: '#D97706', marginTop: '2px' }}>{deletedItems.length}</div>
          </div>
          <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #064D3D', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>STOCK MOVEMENTS</div>
            <div style={{ fontSize: '21px', fontWeight: 900, color: '#064D3D', marginTop: '2px' }}>{stockMovements.length}</div>
          </div>
          <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #7C3AED', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>APP CRASHES</div>
            <div style={{ fontSize: '21px', fontWeight: 900, color: '#7C3AED', marginTop: '2px' }}>{crashReports.length}</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              style={{
                padding: '8px 14px',
                borderRadius: '9999px',
                border: activeTab === t.id ? '1.5px solid #0F172A' : '1px solid #CBD5E1',
                backgroundColor: activeTab === t.id ? '#0F172A' : '#FFFFFF',
                color: activeTab === t.id ? '#FFFFFF' : '#334155',
                fontWeight: 700,
                fontSize: '12.5px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              {t.icon}
              <span>{t.label} ({t.count})</span>
            </button>
          ))}
        </div>

        {/* Tab 1: Failed Logins */}
        {activeTab === 'failed_logins' && (
          <div style={{ border: '1px solid #CBD5E1', borderRadius: '12px', overflowX: 'auto', backgroundColor: '#FFFFFF' }}>
            <div style={{
              padding: '10px 14px',
              backgroundColor: '#FEF2F2',
              borderBottom: '1px solid #FECACA',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
            }}>
              <span style={{ fontWeight: 800, fontSize: '13px', color: '#991B1B' }}>
                Failed Login Attempts &amp; Entered Passwords ({filteredFailedLogins.length})
              </span>
              <button
                type="button"
                onClick={() => setRevealPasswords(v => !v)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: '1px solid #FCA5A5',
                  backgroundColor: '#FFFFFF',
                  color: '#991B1B',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {revealPasswords ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>{revealPasswords ? 'Mask Passwords' : 'Reveal Passwords'}</span>
              </button>
            </div>
            <table style={{ width: '100%', minWidth: '820px', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #CBD5E1' }}>
                  <th style={{ padding: '9px 12px', textAlign: 'left' }}>Time</th>
                  <th style={{ padding: '9px 12px', textAlign: 'left' }}>Tried Username</th>
                  <th style={{ padding: '9px 12px', textAlign: 'left' }}>Tried Password</th>
                  <th style={{ padding: '9px 12px', textAlign: 'left' }}>Failure Reason</th>
                  <th style={{ padding: '9px 12px', textAlign: 'left' }}>Device / OS User</th>
                </tr>
              </thead>
              <tbody>
                {filteredFailedLogins.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: '26px', textAlign: 'center', color: '#64748B' }}>
                      No failed login attempts recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredFailedLogins.map(fl => (
                    <tr key={fl.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', fontSize: '11.5px', color: '#475569' }}>
                        {formatTimestamp(fl.timestamp)}
                      </td>
                      <td style={{ padding: '8px 12px', fontWeight: 800 }}>{fl.username}</td>
                      <td style={{ padding: '8px 12px' }}>
                        <code style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          backgroundColor: '#FEF2F2',
                          border: '1px solid #FECACA',
                          color: '#B91C1C',
                          fontWeight: 700,
                        }}>
                          {revealPasswords ? fl.attemptedPassword : '••••••••'}
                        </code>
                      </td>
                      <td style={{ padding: '8px 12px', color: '#991B1B', fontWeight: 600 }}>{fl.reason}</td>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ fontWeight: 700 }}>{fl.deviceName}</div>
                        <div style={{ fontSize: '11px', color: '#64748B' }}>
                          {fl.osUser} • {fl.os} • v{fl.appVersion}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Devices & Activity */}
        {activeTab === 'devices' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setSelectedDeviceId('ALL')}
                style={{
                  textAlign: 'left',
                  padding: '14px',
                  borderRadius: '10px',
                  border: selectedDeviceId === 'ALL' ? '2px solid #064D3D' : '1px solid #CBD5E1',
                  backgroundColor: selectedDeviceId === 'ALL' ? '#ECFDF5' : '#FFFFFF',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontWeight: 800, fontSize: '13.5px', color: '#064D3D' }}>All Logged-In Devices ({devices.length})</div>
                <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '4px' }}>
                  Click any individual device card to filter activity done from that machine.
                </div>
              </button>

              {devices.map(dev => {
                const isSelected = selectedDeviceId === dev.deviceId;
                const isThisPc = dev.deviceId === currentDeviceId;
                return (
                  <button
                    key={dev.id}
                    type="button"
                    onClick={() => setSelectedDeviceId(dev.deviceId)}
                    style={{
                      textAlign: 'left',
                      padding: '14px',
                      borderRadius: '10px',
                      border: isSelected ? '2px solid #0284C7' : '1px solid #CBD5E1',
                      backgroundColor: isSelected ? '#F0F9FF' : '#FFFFFF',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontWeight: 800, fontSize: '13.5px', color: '#0F172A' }}>{dev.deviceName}</span>
                      {isThisPc && <Badge variant="success" size="sm">This Device</Badge>}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '4px' }}>
                      User: <strong>{dev.lastUsername}</strong> ({dev.lastRole}) • OS: {dev.os} ({dev.osUser})
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px' }}>
                      Last Active: {formatTimestamp(dev.lastSeenAt)}
                    </div>
                    <div style={{ fontSize: '10px', color: '#94A3B8', marginTop: '2px', fontFamily: 'monospace' }}>
                      {dev.deviceId} • v{dev.appVersion}
                    </div>
                  </button>
                );
              })}
            </div>

            <div style={{ border: '1px solid #CBD5E1', borderRadius: '12px', overflowX: 'auto', backgroundColor: '#FFFFFF' }}>
              <div style={{ padding: '10px 14px', backgroundColor: '#F1F5F9', borderBottom: '1px solid #CBD5E1', fontWeight: 800, fontSize: '13px' }}>
                Activity Timeline ({filteredActivity.length}) {selectedDeviceId !== 'ALL' ? `• Device: ${selectedDeviceId}` : ''}
              </div>
              <table style={{ width: '100%', minWidth: '820px', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #CBD5E1' }}>
                    <th style={{ padding: '8px 12px', textAlign: 'left' }}>Time</th>
                    <th style={{ padding: '8px 12px', textAlign: 'left' }}>Device</th>
                    <th style={{ padding: '8px 12px', textAlign: 'left' }}>User</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center' }}>Action</th>
                    <th style={{ padding: '8px 12px', textAlign: 'left' }}>Entity &amp; Record</th>
                    <th style={{ padding: '8px 12px', textAlign: 'left' }}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredActivity.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#64748B' }}>
                        No activity logs found for this filter yet.
                      </td>
                    </tr>
                  ) : (
                    filteredActivity.map(a => (
                      <tr key={a.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '7px 12px', whiteSpace: 'nowrap', fontSize: '11.5px', color: '#475569' }}>
                          {formatTimestamp(a.timestamp)}
                        </td>
                        <td style={{ padding: '7px 12px', fontWeight: 700 }}>{a.deviceName}</td>
                        <td style={{ padding: '7px 12px' }}>
                          <span style={{ fontWeight: 700 }}>{a.username}</span>{' '}
                          <span style={{ fontSize: '11px', color: '#64748B' }}>({a.role})</span>
                        </td>
                        <td style={{ padding: '7px 12px', textAlign: 'center' }}>
                          <Badge
                            variant={
                              a.action === 'DELETE' || a.action === 'BULK_DELETE'
                                ? 'danger'
                                : a.action === 'LOGIN'
                                ? 'primary'
                                : a.action === 'STOCK_ADJUST'
                                ? 'warning'
                                : 'success'
                            }
                            size="sm"
                          >
                            {a.action}
                          </Badge>
                        </td>
                        <td style={{ padding: '7px 12px' }}>
                          <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 700 }}>[{a.entityType}]</span>{' '}
                          <span style={{ fontWeight: 700 }}>{a.entityLabel}</span>
                        </td>
                        <td style={{ padding: '7px 12px', color: '#475569' }}>{a.details || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Deleted Items History */}
        {activeTab === 'deleted_items' && (
          <div style={{ border: '1px solid #CBD5E1', borderRadius: '12px', overflowX: 'auto', backgroundColor: '#FFFFFF' }}>
            <div style={{ padding: '10px 14px', backgroundColor: '#FFFBEB', borderBottom: '1px solid #FDE68A', fontWeight: 800, fontSize: '13px', color: '#92400E' }}>
              Deleted Items, Invoices &amp; Records History ({deletedItems.length})
            </div>
            <table style={{ width: '100%', minWidth: '820px', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #CBD5E1' }}>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Deletion Time</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Type</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Deleted Record</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Details / Snapshot</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Deleted By &amp; Device</th>
                </tr>
              </thead>
              <tbody>
                {deletedItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: '24px', textAlign: 'center', color: '#64748B' }}>
                      No deletions recorded yet. Future deletions across Products, Invoices, POs, Customers, Staff &amp; Electricians appear here automatically.
                    </td>
                  </tr>
                ) : (
                  deletedItems.map(d => (
                    <tr key={d.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', fontSize: '11.5px', color: '#475569' }}>
                        {formatTimestamp(d.timestamp)}
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <Badge variant="danger" size="sm">{d.entityType}</Badge>
                      </td>
                      <td style={{ padding: '8px 12px', fontWeight: 800, color: '#0F172A' }}>{d.entityLabel}</td>
                      <td style={{ padding: '8px 12px', color: '#475569' }}>{d.details || '—'}</td>
                      <td style={{ padding: '8px 12px' }}>
                        <span style={{ fontWeight: 700 }}>{d.username}</span>{' '}
                        <span style={{ fontSize: '11px', color: '#64748B' }}>on {d.deviceName}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 4: All Stock Movements */}
        {activeTab === 'stock_movements' && (
          <div style={{ border: '1px solid #CBD5E1', borderRadius: '12px', overflowX: 'auto', backgroundColor: '#FFFFFF' }}>
            <div style={{ padding: '10px 14px', backgroundColor: '#F1F5F9', borderBottom: '1px solid #CBD5E1', fontWeight: 800, fontSize: '13px' }}>
              All Stock Movement History &amp; Timing ({filteredMovements.length})
            </div>
            <table style={{ width: '100%', minWidth: '840px', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #CBD5E1' }}>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Exact Time</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Product</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Type</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Qty</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Stock Change</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Reason &amp; Reference</th>
                </tr>
              </thead>
              <tbody>
                {filteredMovements.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#64748B' }}>
                      No stock movements found.
                    </td>
                  </tr>
                ) : (
                  filteredMovements.map(m => (
                    <tr key={m.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '7px 12px', whiteSpace: 'nowrap', fontSize: '11.5px', color: '#475569' }}>
                        {formatTimestamp(m.date)}
                      </td>
                      <td style={{ padding: '7px 12px', fontWeight: 700 }}>{m.productName}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'center' }}>
                        <Badge
                          variant={m.type === 'IN' ? 'success' : m.type === 'OUT' ? 'warning' : 'danger'}
                          size="sm"
                        >
                          {m.type}
                        </Badge>
                      </td>
                      <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 800 }}>
                        {m.type === 'IN' ? `+${m.quantity}` : `-${m.quantity}`}
                      </td>
                      <td style={{ padding: '7px 12px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>
                        {m.previousStock} → {m.newStock}
                      </td>
                      <td style={{ padding: '7px 12px', color: '#475569' }}>
                        {m.reason} {m.referenceId ? `(${m.referenceId})` : ''}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 5: App Crash Reports */}
        {activeTab === 'crashes' && (
          <div style={{ border: '1px solid #CBD5E1', borderRadius: '12px', overflowX: 'auto', backgroundColor: '#FFFFFF' }}>
            <div style={{ padding: '10px 14px', backgroundColor: '#F5F3FF', borderBottom: '1px solid #DDD6FE', fontWeight: 800, fontSize: '13px', color: '#5B21B6' }}>
              Multi-Device App Crash &amp; Unhandled Error Telemetry ({filteredCrashes.length})
            </div>
            <table style={{ width: '100%', minWidth: '820px', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #CBD5E1' }}>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Crash Time</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Crashed Device</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Version &amp; Route</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Error Message &amp; Stack</th>
                </tr>
              </thead>
              <tbody>
                {filteredCrashes.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: '24px', textAlign: 'center', color: '#64748B' }}>
                      No crashes recorded across any device.
                    </td>
                  </tr>
                ) : (
                  filteredCrashes.map(c => (
                    <tr key={c.id} style={{ borderBottom: '1px solid #F1F5F9', verticalAlign: 'top' }}>
                      <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', fontSize: '11.5px', color: '#475569' }}>
                        {formatTimestamp(c.timestamp)}
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ fontWeight: 800, color: '#0F172A' }}>{c.deviceName}</div>
                        <div style={{ fontSize: '11px', color: '#64748B' }}>
                          {c.osUser} • {c.os} {c.username ? `• User: ${c.username}` : ''}
                        </div>
                        <div style={{ fontSize: '10px', color: '#94A3B8', fontFamily: 'monospace' }}>{c.deviceId}</div>
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <Badge variant="primary" size="sm">v{c.appVersion}</Badge>
                        <div style={{ fontSize: '11.5px', color: '#475569', fontFamily: 'monospace', marginTop: '4px' }}>
                          {c.route}
                        </div>
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ fontWeight: 700, color: '#B91C1C', wordBreak: 'break-word' }}>
                          {c.errorMessage}
                        </div>
                        {c.stack && (
                          <div style={{ marginTop: '6px' }}>
                            <button
                              type="button"
                              onClick={() => setExpandedCrashId(expandedCrashId === c.id ? null : c.id)}
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                color: '#5B21B6',
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                cursor: 'pointer',
                                textDecoration: 'underline',
                              }}
                            >
                              {expandedCrashId === c.id ? 'Hide Stack Trace' : 'View Stack Trace'}
                            </button>
                            {expandedCrashId === c.id && (
                              <pre style={{
                                marginTop: '6px',
                                padding: '8px 10px',
                                backgroundColor: '#0F172A',
                                color: '#E2E8F0',
                                borderRadius: '8px',
                                fontSize: '11px',
                                overflowX: 'auto',
                                maxWidth: '520px',
                                whiteSpace: 'pre-wrap',
                              }}>
                                {c.stack}
                              </pre>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
};

export default DeveloperConsole;
