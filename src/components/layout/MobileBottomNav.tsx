import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Package, Receipt, LayoutGrid, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const MobileBottomNav: React.FC = () => {
  const { role } = useAuth();
  const location = useLocation();
  const currentRole = role || 'staff';

  const items =
    currentRole === 'admin'
      ? [
          { label: 'Dashboard', to: '/', matchPath: '/', icon: LayoutDashboard },
          { label: 'Products', to: '/products', matchPath: '/products', icon: Package },
          { label: 'Bills', to: '/sales?tab=history', matchPath: '/sales', icon: Receipt },
          { label: 'Other', to: '/other', matchPath: '/other', icon: LayoutGrid },
        ]
      : [
          { label: 'Products', to: '/products', matchPath: '/products', icon: Package },
          { label: 'Bills', to: '/sales?tab=history', matchPath: '/sales', icon: Receipt },
          { label: 'Customers', to: '/customers', matchPath: '/customers', icon: Users },
          { label: 'Other', to: '/other', matchPath: '/other', icon: LayoutGrid },
        ];

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.matchPath === '/'
            ? location.pathname === '/'
            : location.pathname.startsWith(item.matchPath);

        return (
          <NavLink
            key={item.matchPath}
            to={item.to}
            className={`mobile-bottom-nav-item${isActive ? ' active' : ''}`}
          >
            <Icon size={20} strokeWidth={isActive ? 2.4 : 1.9} />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
};
