import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { SignUpPage } from './pages/SignUpPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { EditProfilePage } from './pages/EditProfilePage';
import { PrivacySettingsPage } from './pages/PrivacySettingsPage';
import { QrGeneratorPage } from './pages/QrGeneratorPage';
import { QrScanPreviewPage } from './pages/QrScanPreviewPage';
import { PopPage } from './pages/PopPage';
import { ActivityPage } from './pages/ActivityPage';
import { PublicProfilePage } from './pages/PublicProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import {
  ContactPage,
  CookiePolicyPage,
  HelpPage,
  MaintenancePage,
  NotFoundPage,
  PrivacyPolicyPage,
  TermsPage,
} from './pages/InfoAndLegalPages';

function RequireAuth({ children }) {
  const { profile, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="heyo-container py-16 text-center text-sm text-heyo-muted">
        Loading your private workspace...
      </div>
    );
  }
  if (!profile) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return children;
}

function RequireAdmin({ children }) {
  const { profile, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="heyo-container py-16 text-center text-sm text-heyo-muted">
        Checking role permissions...
      </div>
    );
  }
  if (!profile) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (!['admin', 'superadmin'].includes(profile.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

function AppRoutes() {
  const { profile, platformSettings } = useAuth();
  const location = useLocation();
  const isAdmin = profile && ['admin', 'superadmin'].includes(profile.role);

  const allowDuringMaintenance =
    location.pathname === '/login' ||
    location.pathname === '/maintenance' ||
    isAdmin;

  if (platformSettings.maintenance_mode && !allowDuringMaintenance) {
    return (
      <Layout>
        <MaintenancePage message={platformSettings.maintenance_message} />
      </Layout>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <DashboardPage />
            </RequireAuth>
          }
        />
        <Route
          path="/profile/edit"
          element={
            <RequireAuth>
              <EditProfilePage />
            </RequireAuth>
          }
        />
        <Route
          path="/privacy"
          element={
            <RequireAuth>
              <PrivacySettingsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/qr"
          element={
            <RequireAuth>
              <QrGeneratorPage />
            </RequireAuth>
          }
        />
        <Route
          path="/pop"
          element={
            <RequireAuth>
              <PopPage />
            </RequireAuth>
          }
        />
        <Route
          path="/activity"
          element={
            <RequireAuth>
              <ActivityPage />
            </RequireAuth>
          }
        />
        <Route
          path="/settings"
          element={
            <RequireAuth>
              <SettingsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminDashboardPage />
            </RequireAdmin>
          }
        />

        <Route path="/scan" element={<QrScanPreviewPage />} />
        <Route path="/scan/:token" element={<QrScanPreviewPage />} />
        <Route path="/u/:username" element={<PublicProfilePage />} />

        <Route path="/help" element={<HelpPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/cookies" element={<CookiePolicyPage />} />
        <Route
          path="/maintenance"
          element={<MaintenancePage message={platformSettings.maintenance_message} />}
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
