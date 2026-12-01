import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { getAuthSession } from './api/auth';

// Layouts
import PublicLayout from './components/layout/PublicLayout';
import DashboardLayout from './components/layout/DashboardLayout';
import AdminLayout from './components/layout/AdminLayout';

// Guards
import ProtectedRoute from './components/layout/ProtectedRoute';
import RequirePermission from './components/layout/RequirePermission';
import { PageSpinner } from './components/ui/Spinner';

// Route-level page splitting keeps unrelated workflows out of each entry chunk.
const HomePage = lazy(() => import('./pages/public/HomePage'));
const ProgrammesPage = lazy(() => import('./pages/public/ProgrammesPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));
const LearnersPage = lazy(() => import('./pages/dashboard/LearnersPage'));
const LearnerDetailPage = lazy(() => import('./pages/dashboard/LearnerDetailPage'));
const RegistrationsPage = lazy(() => import('./pages/dashboard/RegistrationsPage'));
const RegistrationDetailPage = lazy(() => import('./pages/dashboard/RegistrationDetailPage'));
const NewRegistrationPage = lazy(() => import('./pages/dashboard/NewRegistrationPage'));
const PaymentInstructionsPage = lazy(() => import('./pages/dashboard/PaymentInstructionsPage'));
const UploadProofPage = lazy(() => import('./pages/dashboard/UploadProofPage'));
const NotificationsPage = lazy(() => import('./pages/dashboard/NotificationsPage'));
const AccountPage = lazy(() => import('./pages/dashboard/AccountPage'));
const SubjectsPage = lazy(() => import('./pages/dashboard/SubjectsPage'));
const CoursewarePage = lazy(() => import('./pages/dashboard/CoursewarePage'));
const AdminOverviewPage = lazy(() => import('./pages/admin/AdminOverviewPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminLearnersPage = lazy(() => import('./pages/admin/AdminLearnersPage'));
const AdminRegistrationsPage = lazy(() => import('./pages/admin/AdminRegistrationsPage'));
const AdminRegistrationDetailPage = lazy(() => import('./pages/admin/AdminRegistrationDetailPage'));
const AdminProgrammesPage = lazy(() => import('./pages/admin/AdminProgrammesPage'));
const AdminSubjectsPage = lazy(() => import('./pages/admin/AdminSubjectsPage'));
const AdminPaymentVerificationPage = lazy(() => import('./pages/admin/AdminPaymentVerificationPage'));
const AdminBankDetailsPage = lazy(() => import('./pages/admin/AdminBankDetailsPage'));
const AdminAuditLogPage = lazy(() => import('./pages/admin/AdminAuditLogPage'));

function NotificationsLayout() {
  const isAdmin = useAuthStore((state) => state.can('dashboard:read:all'));
  return isAdmin ? <AdminLayout /> : <DashboardLayout />;
}

export default function App() {
  const { user, token, can, isReady, setSession, setReady, clearAuth } = useAuthStore();

  useEffect(() => {
    let active = true;
    if (!token) {
      setReady();
      return () => { active = false; };
    }

    getAuthSession()
      .then((response) => {
        if (!active) return;
        if (response.data) setSession(response.data);
        else clearAuth();
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error('Unable to restore the authenticated session:', error);
        clearAuth();
      });

    return () => { active = false; };
  }, []);

  if (!isReady) return <PageSpinner />;

  const landingPath = can('dashboard:read:all')
    ? '/admin'
    : user?.accountType === 'LEARNER' ? '/my-profile' : '/my-learners';

  return (
    <Suspense fallback={<PageSpinner />}>
      <Routes>
      {/* Public */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/programmes" element={<ProgrammesPage />} />
      </Route>

      {/* Auth */}
      <Route path="/login" element={user ? <Navigate to={landingPath} replace /> : <LoginPage />} />
      <Route path="/register" element={user ? <Navigate to={landingPath} replace /> : <RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route
        path="/dashboard"
        element={user ? <Navigate to={landingPath} replace /> : <Navigate to="/login" replace />}
      />

      {/* Learner and parent account pages */}
      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route path="/my-profile" element={<LearnersPage />} />
          <Route path="/my-learners" element={<LearnersPage />} />
          <Route path="/my-learners/:id" element={<LearnerDetailPage />} />
          <Route path="/my-registrations" element={<RegistrationsPage />} />
          <Route path="/my-registrations/new" element={<NewRegistrationPage />} />
          <Route path="/my-registrations/:id" element={<RegistrationDetailPage />} />
          <Route path="/payment-instructions" element={<PaymentInstructionsPage />} />
          <Route path="/upload-proof/:paymentId" element={<UploadProofPage />} />
          <Route path="/my-subjects" element={<SubjectsPage />} />
          <Route path="/my-courseware" element={<CoursewarePage />} />
          <Route path="/account" element={<AccountPage />} />
        </Route>
      </Route>

      {/* Admin */}
      <Route element={<ProtectedRoute />}>
        <Route element={<RequirePermission perm="dashboard:read:all" />}>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<AdminOverviewPage />} />
          <Route element={<RequirePermission perm="users:read:all" />}>
            <Route path="/admin/users" element={<AdminUsersPage />} />
          </Route>
          <Route element={<RequirePermission perm="learners:read:all" />}>
            <Route path="/admin/learners" element={<AdminLearnersPage />} />
          </Route>
          <Route element={<RequirePermission perm="registrations:read:all" />}>
            <Route path="/admin/registrations" element={<AdminRegistrationsPage />} />
            <Route path="/admin/registrations/:id" element={<AdminRegistrationDetailPage />} />
          </Route>
          <Route element={<RequirePermission perm="programmes:manage" />}>
            <Route path="/admin/programmes" element={<AdminProgrammesPage />} />
          </Route>
          <Route element={<RequirePermission perm="subjects:manage" />}>
            <Route path="/admin/subjects" element={<AdminSubjectsPage />} />
          </Route>
          <Route element={<RequirePermission perm="courseware:manage" />}>
            <Route path="/admin/courseware" element={<CoursewarePage />} />
          </Route>
          <Route element={<RequirePermission perm="payments:verify" />}>
            <Route path="/admin/payment-verification" element={<AdminPaymentVerificationPage />} />
          </Route>
          <Route element={<RequirePermission perm="bank-details:manage" />}>
            <Route path="/admin/bank-details" element={<AdminBankDetailsPage />} />
          </Route>
          <Route element={<RequirePermission perm="audit:read" />}>
            <Route path="/admin/audit-log" element={<AdminAuditLogPage />} />
          </Route>
          <Route element={<RequirePermission perm="users:manage:own" />}>
            <Route path="/admin/account" element={<AccountPage />} />
          </Route>
        </Route>
        </Route>
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<RequirePermission perm="notifications:read" />}>
          <Route element={<NotificationsLayout />}>
            <Route path="/notifications" element={<NotificationsPage />} />
          </Route>
        </Route>
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
