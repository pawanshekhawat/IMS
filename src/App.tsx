import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Products } from './pages/Products';
import { NonGstProducts } from './pages/NonGstProducts';
import { SalesBilling } from './pages/SalesBilling';
import { Quotations } from './pages/Quotations';
import { Customers } from './pages/Customers';
import { Purchases } from './pages/Purchases';
import { Suppliers } from './pages/Suppliers';
import { Inventory } from './pages/Inventory';
import { Expenses } from './pages/Expenses';
import { Reports } from './pages/Reports';
import { GstReports } from './pages/GstReports';
import { Electricians } from './pages/Electricians';
import { SiteManagement } from './pages/SiteManagement';
import { StaffManagement } from './pages/StaffManagement';
import { Settings } from './pages/Settings';
import { DeveloperConsole } from './pages/DeveloperConsole';
import { AppUpdates } from './pages/AppUpdates';
import { OtherPages } from './pages/OtherPages';

import { AutoUpdateManager } from './components/common/AutoUpdateManager';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 5, // 5 minutes cache
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AutoUpdateManager />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              {/* Admin-only routes */}
              <Route
                index
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="purchases"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Purchases />
                  </ProtectedRoute>
                }
              />
              <Route
                path="suppliers"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Suppliers />
                  </ProtectedRoute>
                }
              />
              <Route
                path="expenses"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Expenses />
                  </ProtectedRoute>
                }
              />
              <Route
                path="reports"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Reports />
                  </ProtectedRoute>
                }
              />
              <Route
                path="gst-reports"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <GstReports />
                  </ProtectedRoute>
                }
              />
              <Route
                path="without-gst-products"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <NonGstProducts />
                  </ProtectedRoute>
                }
              />
              <Route
                path="quotations"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Quotations />
                  </ProtectedRoute>
                }
              />
              <Route
                path="electricians"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Electricians />
                  </ProtectedRoute>
                }
              />
              <Route
                path="sites"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <SiteManagement />
                  </ProtectedRoute>
                }
              />
              <Route
                path="staff"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <StaffManagement />
                  </ProtectedRoute>
                }
              />
              <Route
                path="settings"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Settings />
                  </ProtectedRoute>
                }
              />
              <Route
                path="developer"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <DeveloperConsole />
                  </ProtectedRoute>
                }
              />

              {/* Shared routes accessible to both Staff and Admin */}
              <Route path="sales" element={<SalesBilling />} />
              <Route path="products" element={<Products />} />
              <Route path="customers" element={<Customers />} />
              <Route path="inventory" element={<Inventory />} />
              <Route path="updates" element={<AppUpdates />} />
              <Route path="other" element={<OtherPages />} />
            </Route>

            {/* Catch-all redirect to login */}
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
