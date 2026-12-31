import React, { useEffect } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { dataService } from '../../services/dataService';

export const AppLayout: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    void dataService.getStoreProfile().catch(() => {});
    void dataService.getGstSettings().catch(() => {});
    void dataService.getAppSettings().catch(() => {});
  }, []);

  const handleNewSaleClick = () => {
    navigate('/sales');
  };

  return (
    <div className="app-shell" style={{ display: 'flex', width: '100%', height: '100vh', overflow: 'hidden' }}>
      <Sidebar onNewSaleClick={handleNewSaleClick} />
      <main
        className="app-main"
        style={{
          flex: 1,
          minWidth: 0,
          maxWidth: '100%',
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'var(--color-neutral-200)',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <div className="app-scroll" style={{ flex: 1, minWidth: 0, maxWidth: '100%', overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <Outlet />
        </div>
        <MobileBottomNav />
      </main>
    </div>
  );
};
