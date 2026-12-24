import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Warehouse,
  ShoppingBag,
  Truck,
  ReceiptText,
  BarChart3,
  FileText,
  Layers,
  Settings,
  RefreshCw,
  Wrench,
  MapPin,
  BadgeIndianRupee,
  LogOut,
  UserCheck,
  ChevronRight,
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { useAuth } from '../context/AuthContext';

export const OtherPages: React.FC = () => {
  const navigate = useNavigate();
  const { user, role, logout } = useAuth();
  const currentRole = role || 'staff';

  // Excludes hidden mobile pages (Billing & Sales POS, GST Reports)
  const otherItems = [
    { label: 'Quotations / Estimates', desc: 'Create & share price quotes', path: '/quotations', icon: FileText, color: '#0369A1', bg: '#E0F2FE', roles: ['admin'] },
    { label: 'Customers & Khata', desc: 'Ledgers & dues', path: '/customers', icon: Users, color: '#064D3D', bg: '#DCFCE7', roles: ['admin', 'staff'] },
    { label: 'Electricians', desc: 'Partners, sites & forms', path: '/electricians', icon: Wrench, color: '#B45309', bg: '#FEF3C7', roles: ['admin'] },
    { label: 'Site Management', desc: 'Upcoming sites & deadlines', path: '/sites', icon: MapPin, color: '#DC2626', bg: '#FEE2E2', roles: ['admin'] },
    { label: 'Staff & Attendance', desc: 'Shifts, logs & salaries', path: '/staff', icon: BadgeIndianRupee, color: '#7C3AED', bg: '#F3E8FF', roles: ['admin'] },
    { label: 'Inventory & Stock', desc: 'Low stock & movements', path: '/inventory', icon: Warehouse, color: '#0F766E', bg: '#CCFBF1', roles: ['admin', 'staff'] },
    { label: 'Without GST Products', desc: 'Non-GST item catalog', path: '/without-gst-products', icon: Layers, color: '#475569', bg: '#F1F5F9', roles: ['admin'] },
    { label: 'Purchases', desc: 'Supplier POs & inward', path: '/purchases', icon: ShoppingBag, color: '#1D4ED8', bg: '#DBEAFE', roles: ['admin'] },
    { label: 'Suppliers', desc: 'Vendors & pay balances', path: '/suppliers', icon: Truck, color: '#4338CA', bg: '#E0E7FF', roles: ['admin'] },
    { label: 'Expenses', desc: 'Showroom bills & costs', path: '/expenses', icon: ReceiptText, color: '#BE123C', bg: '#FFE4E6', roles: ['admin'] },
    { label: 'Business Reports', desc: 'Profit, stock & top sellers', path: '/reports', icon: BarChart3, color: '#065F46', bg: '#D1FAE5', roles: ['admin'] },
    { label: 'App Updates', desc: 'Check latest version / APK', path: '/updates', icon: RefreshCw, color: '#0284C7', bg: '#E0F2FE', roles: ['admin', 'staff'] },
    { label: 'Settings', desc: 'Showroom, passwords & dev', path: '/settings', icon: Settings, color: '#334155', bg: '#E2E8F0', roles: ['admin'] },
  ].filter(item => item.roles.includes(currentRole));

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <>
      <Header
        title="Other Sections"
        subtitle="All showroom modules, reports & tools"
      />

      <div style={{ padding: '18px 16px 32px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div
          className="other-hub-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: '12px',
          }}
        >
          {otherItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '13px 14px',
                  backgroundColor: '#FFFFFF',
                  border: '1px solid var(--color-neutral-300)',
                  borderRadius: '14px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0 }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      backgroundColor: item.bg,
                      color: item.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={19} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A', lineHeight: 1.25 }}>
                      {item.label}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px', lineHeight: 1.25 }}>
                      {item.desc}
                    </div>
                  </div>
                </div>
                <ChevronRight size={16} color="#94A3B8" style={{ flexShrink: 0 }} />
              </button>
            );
          })}
        </div>

        {/* Account & Logout Card */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid var(--color-neutral-300)',
            borderRadius: '14px',
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                backgroundColor: 'var(--color-primary-100)',
                color: 'var(--color-primary-800)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <UserCheck size={17} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A' }}>
                {user?.displayName || (currentRole === 'admin' ? 'Admin' : 'Staff')}
              </div>
              <div style={{ fontSize: '11.5px', color: '#64748B', textTransform: 'capitalize' }}>
                Signed in ({currentRole})
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              border: '1px solid #FCA5A5',
              backgroundColor: '#FEF2F2',
              color: '#B91C1C',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <LogOut size={15} />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </>
  );
};

export default OtherPages;
