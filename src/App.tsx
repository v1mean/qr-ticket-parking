import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterBusinessPage } from '@/pages/auth/RegisterBusinessPage';
import { SetupWizardPage } from '@/pages/auth/SetupWizardPage';
import { AcceptInvitePage } from '@/pages/auth/AcceptInvitePage';
import { CustomerCheckinPage } from '@/pages/customer/CustomerCheckinPage';
import { StandaloneReceiptPage } from '@/pages/customer/StandaloneReceiptPage';
import { StaffDashboardPage } from '@/pages/staff/StaffDashboardPage';
import { CheckinRequestsPage } from '@/pages/staff/CheckinRequestsPage';
import { CheckoutPage } from '@/pages/staff/CheckoutPage';
import { ParkingHistoryPage } from '@/pages/staff/ParkingHistoryPage';
import { ReportsPage } from '@/pages/staff/ReportsPage';
import { StaffManagementPage } from '@/pages/staff/StaffManagementPage';
import { ParkingSettingsPage } from '@/pages/staff/ParkingSettingsPage';
import { PlatformAdminPage } from '@/pages/admin/PlatformAdminPage';
import type { BusinessRole } from '@/types';

function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: React.ReactNode;
  allowedRoles?: BusinessRole[];
}) {
  const { isAuthenticated, isLoading, role } = useAuth();

  if (isLoading) {
    return null;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && role && !allowedRoles.includes(role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

function PlatformAdminRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, profile, isPreviewMode } = useAuth();

  if (isLoading) {
    return null;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isPreviewMode && profile?.system_role !== 'platform_admin') {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Customer Check-in & Receipt Routes (Phases 3 & 4) */}
          <Route path="/checkin/:qrToken" element={<CustomerCheckinPage />} />
          <Route
            path="/checkin/:qrToken/status/:receiptToken"
            element={<CustomerCheckinPage />}
          />
          <Route path="/receipt/:receiptToken" element={<StandaloneReceiptPage />} />

          {/* Public Auth & Onboarding Routes (Phase 2) */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterBusinessPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
          <Route
            path="/setup"
            element={
              <ProtectedRoute allowedRoles={['owner']}>
                <SetupWizardPage />
              </ProtectedRoute>
            }
          />

          {/* Protected Staff & Owner Dashboard Routes */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<StaffDashboardPage />} />
            <Route path="requests" element={<CheckinRequestsPage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="history" element={<ParkingHistoryPage />} />
            <Route
              path="reports"
              element={
                <ProtectedRoute allowedRoles={['owner', 'manager']}>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            {/* Phase 2 Completed Owner Pages */}
            <Route
              path="staff"
              element={
                <ProtectedRoute allowedRoles={['owner']}>
                  <StaffManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="settings"
              element={
                <ProtectedRoute allowedRoles={['owner']}>
                  <ParkingSettingsPage />
                </ProtectedRoute>
              }
            />
          </Route>

          {/* Phase 7: Platform Administrator Dashboard */}
          <Route
            path="/admin"
            element={
              <PlatformAdminRoute>
                <PlatformAdminPage />
              </PlatformAdminRoute>
            }
          />

          {/* Default Redirect */}
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
