import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UnsavedGuardProvider } from './context/UnsavedGuardContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { SetupPage } from './pages/SetupPage';
import { DashboardPage } from './pages/DashboardPage';
import { PagesManagerPage } from './pages/PagesManagerPage';
import { PageEditorPage } from './pages/PageEditorPage';
import { ProductsPage } from './pages/ProductsPage';
import { ProductPageSectionsPage } from './pages/ProductPageSectionsPage';
import { ContactUsManagerPage } from './pages/ContactUsManagerPage';
import { InquiriesPage } from './pages/InquiriesPage';
import { BlogPage } from './pages/BlogPage';
import { MediaLibraryPage } from './pages/MediaLibraryPage';
import { DesignPage } from './pages/DesignPage';
import { GlobalSeoPage } from './pages/GlobalSeoPage';
import { SettingsBackupsPage } from './pages/SettingsBackupsPage';
import { AdminSettingsPage } from './pages/AdminSettingsPage';
import { SocialMediaPage } from './pages/SocialMediaPage';
import { ChangeHistoryPage } from './pages/ChangeHistoryPage';
import { ContentPublishingManagerPage } from './pages/ContentPublishingManagerPage';

function AppRoutes() {
  const { loading, needsSetup, authenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-medium text-slate-500">
        Verifying administrator session...
      </div>
    );
  }

  if (needsSetup) {
    return <SetupPage />;
  }

  if (!authenticated) {
    if (location.pathname !== '/' && location.pathname !== '/login') {
      return <Navigate to="/" replace />;
    }
    return <LoginPage />;
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/pages" element={<PagesManagerPage />} />
        <Route path="/pages/:slug" element={<PageEditorPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/product-sections" element={<ProductPageSectionsPage />} />
        <Route path="/contact-manager" element={<ContactUsManagerPage />} />
        <Route path="/inquiries" element={<InquiriesPage />} />
        <Route path="/inquiry-settings" element={<ContactUsManagerPage initialTab="settings" />} />
        <Route path="/blog" element={<BlogPage />} />
        <Route path="/media" element={<MediaLibraryPage />} />
        <Route path="/design" element={<DesignPage />} />
        <Route path="/social" element={<SocialMediaPage />} />
        <Route path="/publishing-manager" element={<ContentPublishingManagerPage />} />
        <Route path="/history" element={<ChangeHistoryPage />} />
        <Route path="/seo" element={<GlobalSeoPage />} />
        <Route path="/admin-settings" element={<AdminSettingsPage />} />
        <Route path="/settings" element={<SettingsBackupsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename="/admin">
        <UnsavedGuardProvider>
          <AppRoutes />
        </UnsavedGuardProvider>
      </BrowserRouter>
    </AuthProvider>
  );
}
