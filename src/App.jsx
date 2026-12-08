import { useEffect } from 'react';
import { Toaster } from 'sonner';
import { PublicLayout } from './components/layout/PublicLayout.jsx';
import { ArmxLogo } from './components/shared/NexusLogo.jsx';
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx';
import { Link, RouterProvider, useRouter } from './contexts/RouterContext.jsx';
import { ThemeProvider, useTheme } from './contexts/ThemeContext.jsx';
import { AdminAgentsPage } from './pages/admin/AdminAgentsPage.jsx';
import { AdminAiConfigPage } from './pages/admin/AdminAiConfigPage.jsx';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage.jsx';
import { AdminAnnouncementsPage } from './pages/admin/AdminAnnouncementsPage.jsx';
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage.jsx';
import { AdminDocumentsPage } from './pages/admin/AdminDocumentsPage.jsx';
import { AdminModerationPage } from './pages/admin/AdminModerationPage.jsx';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage.jsx';
import { AdminPlatformSettingsPage } from './pages/admin/AdminPlatformSettingsPage.jsx';
import { AdminProfilePage } from './pages/admin/AdminProfilePage.jsx';
import { AdminUsersPage } from './pages/admin/AdminUsersPage.jsx';
import { SignInPage } from './pages/auth/SignInPage.jsx';
import { SignUpPage } from './pages/auth/SignUpPage.jsx';
import { AgentsPage } from './pages/dashboard/AgentsPage.jsx';
import { ChatWorkspace } from './pages/dashboard/ChatWorkspace.jsx';
import { DashboardOverview } from './pages/dashboard/DashboardOverview.jsx';
import { DocumentsPage } from './pages/dashboard/DocumentsPage.jsx';
import { HistoryPage } from './pages/dashboard/HistoryPage.jsx';
import { MemoryPage } from './pages/dashboard/MemoryPage.jsx';
import { ProfilePage } from './pages/dashboard/ProfilePage.jsx';
import { SavedItemsPage } from './pages/dashboard/SavedItemsPage.jsx';
import { SettingsPage } from './pages/dashboard/SettingsPage.jsx';
import { TasksPage } from './pages/dashboard/TasksPage.jsx';
import { UsageAnalyticsPage } from './pages/dashboard/UsageAnalyticsPage.jsx';
import { WritingWorkspace } from './pages/dashboard/WritingWorkspace.jsx';
import { AboutPage } from './pages/public/AboutPage.jsx';
import { FeaturesPage } from './pages/public/FeaturesPage.jsx';
import { HomePage } from './pages/public/HomePage.jsx';
import { PricingPage } from './pages/public/PricingPage.jsx';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const { navigate } = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      navigate('/signin', true);
    }
  }, [loading, user, navigate]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-sm text-slate-500 dark:bg-[#080A0F] dark:text-slate-400">
        <ArmxLogo className="h-9 w-9" />
        <span className="font-display text-xs tracking-wide">Loading Armx AI studio...</span>
      </div>
    );
  }

  if (!user) return null;
  return <>{children}</>;
}

function AdminRoute({ children }) {
  const { user, loading } = useAuth();
  const { navigate } = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      navigate('/signin', true);
    }
  }, [loading, user, navigate]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-sm text-slate-500 dark:bg-[#080A0F] dark:text-slate-400">
        <ArmxLogo className="h-9 w-9" />
        <span className="font-display text-xs tracking-wide">
          Verifying Super Admin clearance...
        </span>
      </div>
    );
  }

  if (!user) return null;

  if (user.role !== 'admin') {
    return (
      <PublicLayout>
        <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 text-center">
          <p className="font-mono text-xs text-red-500">403 · FORBIDDEN</p>
          <h1 className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white">
            Super Admin access required
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            This console is restricted to authorized Armx AI platform administrators.
          </p>
          <Link
            to="/dashboard"
            className="mt-6 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white shadow-sm shadow-blue-950/20 hover:bg-blue-500"
          >
            Return to Workspace
          </Link>
        </div>
      </PublicLayout>
    );
  }

  return <>{children}</>;
}

function GuestOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  const { navigate } = useRouter();

  useEffect(() => {
    if (!loading && user) {
      navigate(user.role === 'admin' ? '/admin' : '/dashboard', true);
    }
  }, [loading, user, navigate]);

  if (loading) return null;
  if (user) return null;
  return <>{children}</>;
}

function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 text-center">
        <p className="font-mono text-xs text-slate-400">404</p>
        <h1 className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          The requested page does not exist in Armx AI.
        </p>
        <Link
          to="/"
          className="mt-6 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white shadow-sm shadow-blue-950/20 hover:bg-blue-500"
        >
          Return Home
        </Link>
      </div>
    </PublicLayout>
  );
}

function AppRoutes() {
  const { pathname } = useRouter();
  const { theme } = useTheme();

  let view;
  switch (pathname) {
    case '/':
      view = <HomePage />;
      break;
    case '/features':
      view = <FeaturesPage />;
      break;
    case '/pricing':
      view = <PricingPage />;
      break;
    case '/about':
      view = <AboutPage />;
      break;
    case '/signin':
      view = (
        <GuestOnlyRoute>
          <SignInPage />
        </GuestOnlyRoute>
      );
      break;
    case '/signup':
      view = (
        <GuestOnlyRoute>
          <SignUpPage />
        </GuestOnlyRoute>
      );
      break;
    case '/dashboard':
      view = (
        <ProtectedRoute>
          <DashboardOverview />
        </ProtectedRoute>
      );
      break;
    case '/dashboard/chat':
      view = (
        <ProtectedRoute>
          <ChatWorkspace />
        </ProtectedRoute>
      );
      break;
    case '/dashboard/agents':
      view = (
        <ProtectedRoute>
          <AgentsPage />
        </ProtectedRoute>
      );
      break;
    case '/dashboard/writing':
      view = (
        <ProtectedRoute>
          <WritingWorkspace />
        </ProtectedRoute>
      );
      break;
    case '/dashboard/documents':
      view = (
        <ProtectedRoute>
          <DocumentsPage />
        </ProtectedRoute>
      );
      break;
    case '/dashboard/tasks':
      view = (
        <ProtectedRoute>
          <TasksPage />
        </ProtectedRoute>
      );
      break;
    case '/dashboard/history':
      view = (
        <ProtectedRoute>
          <HistoryPage />
        </ProtectedRoute>
      );
      break;
    case '/dashboard/saved':
      view = (
        <ProtectedRoute>
          <SavedItemsPage />
        </ProtectedRoute>
      );
      break;
    case '/dashboard/memory':
      view = (
        <ProtectedRoute>
          <MemoryPage />
        </ProtectedRoute>
      );
      break;
    case '/dashboard/usage':
      view = (
        <ProtectedRoute>
          <UsageAnalyticsPage />
        </ProtectedRoute>
      );
      break;
    case '/dashboard/settings':
      view = (
        <ProtectedRoute>
          <SettingsPage />
        </ProtectedRoute>
      );
      break;
    case '/dashboard/profile':
      view = (
        <ProtectedRoute>
          <ProfilePage />
        </ProtectedRoute>
      );
      break;
    case '/admin':
      view = (
        <AdminRoute>
          <AdminOverviewPage />
        </AdminRoute>
      );
      break;
    case '/admin/users':
      view = (
        <AdminRoute>
          <AdminUsersPage />
        </AdminRoute>
      );
      break;
    case '/admin/agents':
      view = (
        <AdminRoute>
          <AdminAgentsPage />
        </AdminRoute>
      );
      break;
    case '/admin/ai-config':
      view = (
        <AdminRoute>
          <AdminAiConfigPage />
        </AdminRoute>
      );
      break;
    case '/admin/moderation':
      view = (
        <AdminRoute>
          <AdminModerationPage />
        </AdminRoute>
      );
      break;
    case '/admin/documents':
      view = (
        <AdminRoute>
          <AdminDocumentsPage />
        </AdminRoute>
      );
      break;
    case '/admin/analytics':
      view = (
        <AdminRoute>
          <AdminAnalyticsPage />
        </AdminRoute>
      );
      break;
    case '/admin/settings':
      view = (
        <AdminRoute>
          <AdminPlatformSettingsPage />
        </AdminRoute>
      );
      break;
    case '/admin/announcements':
      view = (
        <AdminRoute>
          <AdminAnnouncementsPage />
        </AdminRoute>
      );
      break;
    case '/admin/audit-logs':
      view = (
        <AdminRoute>
          <AdminAuditLogsPage />
        </AdminRoute>
      );
      break;
    case '/admin/profile':
      view = (
        <AdminRoute>
          <AdminProfilePage />
        </AdminRoute>
      );
      break;
    default:
      view = <NotFoundPage />;
  }

  return (
    <>
      {view}
      <Toaster theme={theme} position="bottom-right" richColors />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RouterProvider>
          <AppRoutes />
        </RouterProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
