import { Suspense, type ReactNode } from 'react';
import { Navigate, Outlet, createBrowserRouter, useLocation } from 'react-router-dom';
import { RouteErrorBoundary } from '@/components/app/route-error-boundary';
import { AppShell } from '@/components/layout/app-shell';
import { AuthLayout } from '@/features/auth/routes/auth-layout';
import { OnboardingLayout } from '@/features/onboarding/routes/onboarding-layout';
import { useAuth } from '@/lib/auth/auth-context';
import { lazyRoute } from '@/lib/router/lazy-route';
import type { AuthSession } from '@/lib/auth/types';

const LoginPage = lazyRoute(() => import('@/features/auth/routes/login-page'), 'LoginPage');
const RegisterPage = lazyRoute(
  () => import('@/features/auth/routes/register-page'),
  'RegisterPage',
);
const ForgotPasswordPage = lazyRoute(
  () => import('@/features/auth/routes/forgot-password-page'),
  'ForgotPasswordPage',
);
const ResetPasswordPage = lazyRoute(
  () => import('@/features/auth/routes/reset-password-page'),
  'ResetPasswordPage',
);
const ProfilePage = lazyRoute(
  () => import('@/features/auth/routes/profile-page'),
  'ProfilePage',
);
const CompanySetupPage = lazyRoute(
  () => import('@/features/onboarding/routes/company-setup-page'),
  'CompanySetupPage',
);
const TeamSetupPage = lazyRoute(
  () => import('@/features/onboarding/routes/team-setup-page'),
  'TeamSetupPage',
);
const DashboardPage = lazyRoute(
  () => import('@/features/dashboard/routes/dashboard-page'),
  'DashboardPage',
);
const PeoplePage = lazyRoute(
  () => import('@/features/people/routes/people-page'),
  'PeoplePage',
);
const CustomersPage = lazyRoute(
  () => import('@/features/customers/routes/customers-page'),
  'CustomersPage',
);
const DealsPage = lazyRoute(
  () => import('@/features/deals/routes/deals-page'),
  'DealsPage',
);
const TasksPage = lazyRoute(
  () => import('@/features/tasks/routes/tasks-page'),
  'TasksPage',
);
const TagsPage = lazyRoute(() => import('@/features/tags/routes/tags-page'), 'TagsPage');
const SegmentsPage = lazyRoute(
  () => import('@/features/segments/routes/segments-page'),
  'SegmentsPage',
);
const CampaignsPage = lazyRoute(
  () => import('@/features/campaigns/routes/campaigns-page'),
  'CampaignsPage',
);
const CommunicationsPage = lazyRoute(
  () => import('@/features/communications/routes/communications-page'),
  'CommunicationsPage',
);
const TemplatesPage = lazyRoute(
  () => import('@/features/templates/routes/templates-page'),
  'TemplatesPage',
);
const WorkflowsPage = lazyRoute(
  () => import('@/features/workflows/routes/workflows-page'),
  'WorkflowsPage',
);
const ReportsPage = lazyRoute(
  () => import('@/features/reports/routes/reports-page'),
  'ReportsPage',
);
const SettingsPage = lazyRoute(
  () => import('@/features/settings/routes/settings-page'),
  'SettingsPage',
);
const SearchPage = lazyRoute(
  () => import('@/features/search/routes/search-page'),
  'SearchPage',
);
const UsersPage = lazyRoute(
  () => import('@/features/system-admin/routes/users-page'),
  'UsersPage',
);
const RolesPage = lazyRoute(
  () => import('@/features/system-admin/routes/roles-page'),
  'RolesPage',
);
const AuditLogsPage = lazyRoute(
  () => import('@/features/system-admin/routes/audit-logs-page'),
  'AuditLogsPage',
);

function LoadingScreen() {
  return (
    <div className="auth-screen">
      <div className="helper-text">Loading session...</div>
    </div>
  );
}

function RouteLoadingScreen() {
  return (
    <div className="page-grid">
      <div className="table-card">
        <div className="helper-text">Loading page...</div>
      </div>
    </div>
  );
}

function withRouteSuspense(element: ReactNode) {
  return <Suspense fallback={<RouteLoadingScreen />}>{element}</Suspense>;
}

function resolveHomePath(session: AuthSession | null) {
  if (!session) {
    return '/login';
  }

  if (!session.company || session.onboarding.requiresCompanySetup) {
    return '/onboarding/company';
  }

  if (
    session.onboarding.requiresPasswordChange ||
    session.onboarding.requiresProfileCompletion
  ) {
    return '/profile';
  }

  return '/dashboard';
}

function PublicOnly() {
  const { isAuthenticated, isBootstrapping, session } = useAuth();

  if (isBootstrapping) {
    return <LoadingScreen />;
  }

  if (isAuthenticated) {
    return <Navigate to={resolveHomePath(session)} replace />;
  }

  return <Outlet />;
}

function ProtectedOnly() {
  const { isAuthenticated, isBootstrapping } = useAuth();
  const location = useLocation();

  if (isBootstrapping) {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}

function WorkspaceOnly() {
  const { session } = useAuth();

  if (!session?.company || session.onboarding.requiresCompanySetup) {
    return <Navigate to="/onboarding/company" replace />;
  }

  return <Outlet />;
}

function CompanySetupOnly() {
  const { session } = useAuth();

  if (session?.company && !session.onboarding.requiresCompanySetup) {
    return <Navigate to={resolveHomePath(session)} replace />;
  }

  return withRouteSuspense(<CompanySetupPage />);
}

export const appRouter = createBrowserRouter([
  {
    element: <PublicOnly />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        element: <AuthLayout />,
        errorElement: <RouteErrorBoundary />,
        children: [
          { path: '/login', element: withRouteSuspense(<LoginPage />) },
          { path: '/register', element: withRouteSuspense(<RegisterPage />) },
          { path: '/forgot-password', element: withRouteSuspense(<ForgotPasswordPage />) },
          { path: '/reset-password', element: withRouteSuspense(<ResetPasswordPage />) },
        ],
      },
    ],
  },
  {
    element: <ProtectedOnly />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        element: <OnboardingLayout />,
        errorElement: <RouteErrorBoundary />,
        children: [
          { path: '/onboarding/company', element: <CompanySetupOnly /> },
          {
            element: <WorkspaceOnly />,
            children: [
              {
                path: '/onboarding/team',
                element: withRouteSuspense(<TeamSetupPage />),
              },
            ],
          },
        ],
      },
      {
        element: <WorkspaceOnly />,
        errorElement: <RouteErrorBoundary />,
        children: [
          {
            element: <AppShell />,
            errorElement: <RouteErrorBoundary />,
            children: [
              { path: '/', element: <Navigate to="/dashboard" replace /> },
              { path: '/dashboard', element: withRouteSuspense(<DashboardPage />) },
              { path: '/people', element: withRouteSuspense(<PeoplePage />) },
              { path: '/customers', element: withRouteSuspense(<CustomersPage />) },
              { path: '/deals', element: withRouteSuspense(<DealsPage />) },
              { path: '/tasks', element: withRouteSuspense(<TasksPage />) },
              { path: '/tags', element: withRouteSuspense(<TagsPage />) },
              { path: '/segments', element: withRouteSuspense(<SegmentsPage />) },
              { path: '/campaigns', element: withRouteSuspense(<CampaignsPage />) },
              {
                path: '/communications',
                element: withRouteSuspense(<CommunicationsPage />),
              },
              { path: '/templates', element: withRouteSuspense(<TemplatesPage />) },
              { path: '/workflows', element: withRouteSuspense(<WorkflowsPage />) },
              { path: '/reports', element: withRouteSuspense(<ReportsPage />) },
              { path: '/settings', element: withRouteSuspense(<SettingsPage />) },
              { path: '/search', element: withRouteSuspense(<SearchPage />) },
              { path: '/profile', element: withRouteSuspense(<ProfilePage />) },
              {
                path: '/system-admin/users',
                element: withRouteSuspense(<UsersPage />),
              },
              {
                path: '/system-admin/roles',
                element: withRouteSuspense(<RolesPage />),
              },
              {
                path: '/system-admin/audit-logs',
                element: withRouteSuspense(<AuditLogsPage />),
              },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
