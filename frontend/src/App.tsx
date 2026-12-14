import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { RequireRole, RequireSession } from './auth/ProtectedRoute';
import { homeFor } from './auth/roles';
import { Layout } from './components/Layout';
import { PageLoader } from './components/Feedback';
import { AdminLayout, ProfileLayout, StudentLayout } from './components/RoleLayout';
import { LanguageProvider, useI18n } from './i18n/LanguageContext';
import { AdminCourseDetailPage } from './pages/AdminCourseDetailPage';
import { AdminCoursesPage } from './pages/AdminCoursesPage';
import { AdminGroupDetailPage } from './pages/AdminGroupDetailPage';
import { AdminStudentsPage } from './pages/AdminStudentsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminAccountDetailPage } from './pages/AdminAccountDetailPage';
import { AdminAccountsPage } from './pages/AdminAccountsPage';
import { AdminCreateAccountPage } from './pages/AdminCreateAccountPage';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { CreateExamPage, EditExamPage } from './pages/ExamEditorPages';
import { ExamDetailsPage } from './pages/ExamDetailsPage';
import { ExamListPage } from './pages/ExamListPage';
import { ExamMethodPage } from './pages/ExamMethodPage';
import { ActivateAccountPage } from './pages/ActivateAccountPage';
import { AttemptPage } from './pages/AttemptPage';
import { AttemptReviewPage } from './pages/AttemptReviewPage';
import { ConfirmEmailPage } from './pages/ConfirmEmailPage';
import { ExamAttemptsPage } from './pages/ExamAttemptsPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { ResultPage } from './pages/ResultPage';
import { StudentExamDetailPage } from './pages/StudentExamDetailPage';
import { StudentExamsPage } from './pages/StudentExamsPage';
import { StudentResultsPage } from './pages/StudentResultsPage';
import { InstructorCourseDetailPage } from './pages/InstructorCourseDetailPage';
import { InstructorCoursesPage } from './pages/InstructorCoursesPage';
import { InstructorGroupDetailPage } from './pages/InstructorGroupDetailPage';
import { InstructorHomePage } from './pages/InstructorHomePage';
import { ExamPreviewPage } from './pages/ExamPreviewPage';
import { ImportQuestionsPage } from './pages/ImportQuestionsPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { StudentHomePage } from './pages/StudentHomePage';
import { AuthShell } from './components/AuthShell';

function NotFoundPage() {
  const { t } = useI18n();
  return (
    <AuthShell>
      <div className="auth-card">
        <h1>{t('notFound.title')}</h1>
        <Link to="/">{t('notFound.link')}</Link>
      </div>
    </AuthShell>
  );
}

// "/" and "/instructor": send the signed-in user to their own dashboard, a visitor to sign in.
function RoleHome() {
  const { status, session } = useAuth();
  const { t } = useI18n();
  if (status === 'loading') return <PageLoader label={t('session.restoring')} />;
  if (!session) return <Navigate to="/login" replace />;
  if (session.mustChangePassword) return <Navigate to="/change-password" replace />;
  return <Navigate to={homeFor(session.user.role)} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      {/* The links the backend emails (PasswordReset:FrontendBaseUrl). Email is off on staging. */}
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/activate-account" element={<ActivateAccountPage />} />
      <Route path="/confirm-email" element={<ConfirmEmailPage />} />
      <Route
        path="/change-password"
        element={
          <RequireSession>
            <ChangePasswordPage />
          </RequireSession>
        }
      />

      {/* Instructor. The original URLs are kept (/exams, /import); /instructor is an entry point to them. */}
      <Route
        element={
          <RequireRole roles={['Instructor']}>
            <Layout />
          </RequireRole>
        }
      >
        <Route path="/instructor" element={<InstructorHomePage />} />
        <Route path="/courses" element={<InstructorCoursesPage />} />
        <Route path="/courses/:subjectId" element={<InstructorCourseDetailPage />} />
        <Route path="/groups/:groupId" element={<InstructorGroupDetailPage />} />
        <Route path="/exams" element={<ExamListPage />} />
        <Route path="/exams/new/method" element={<ExamMethodPage />} />
        <Route path="/exams/new" element={<CreateExamPage />} />
        <Route path="/incidents" element={<IncidentsPage />} />
        <Route path="/exams/:examId/attempts" element={<ExamAttemptsPage />} />
        <Route path="/exams/:examId/attempts/:attemptId" element={<AttemptReviewPage />} />
        <Route path="/import" element={<ImportQuestionsPage />} />
        <Route path="/exams/:examId" element={<ExamDetailsPage />} />
        <Route path="/exams/:examId/edit" element={<EditExamPage />} />
        <Route path="/exams/:examId/preview" element={<ExamPreviewPage />} />
      </Route>

      {/* Administrator */}
      <Route
        path="/admin"
        element={
          <RequireRole roles={['Admin']}>
            <AdminLayout />
          </RequireRole>
        }
      >
        <Route index element={<AdminDashboardPage />} />
        <Route path="accounts" element={<AdminAccountsPage />} />
        <Route path="accounts/:accountId" element={<AdminAccountDetailPage />} />
        <Route path="instructors/new" element={<AdminCreateAccountPage key="Instructor" role="Instructor" />} />
        <Route path="courses" element={<AdminCoursesPage />} />
        <Route path="courses/:subjectId" element={<AdminCourseDetailPage />} />
        <Route path="groups/:groupId" element={<AdminGroupDetailPage />} />
        <Route path="students" element={<AdminStudentsPage />} />
        <Route path="students/new" element={<AdminCreateAccountPage key="Student" role="Student" />} />
      </Route>

      {/* Student: layout and placeholder only; the backend has no student exam endpoints yet. */}
      <Route
        path="/student"
        element={
          <RequireRole roles={['Student']}>
            <StudentLayout />
          </RequireRole>
        }
      >
        <Route index element={<StudentHomePage />} />
        <Route path="exams" element={<StudentExamsPage />} />
        <Route path="results" element={<StudentResultsPage />} />
        <Route path="exams/:examId" element={<StudentExamDetailPage />} />
        <Route path="attempts/:attemptId" element={<AttemptPage />} />
        <Route path="attempts/:attemptId/result" element={<ResultPage />} />
      </Route>

      {/* Notifications: one inbox per account, inside the role's own shell. */}
      <Route
        path="/notifications"
        element={
          <RequireRole roles={['Admin', 'Instructor', 'Student']}>
            <ProfileLayout />
          </RequireRole>
        }
      >
        <Route index element={<NotificationsPage />} />
      </Route>

      {/* Profile: the same screen for every role, inside that role's own shell. */}
      <Route
        path="/profile"
        element={
          <RequireRole roles={['Admin', 'Instructor', 'Student']}>
            <ProfileLayout />
          </RequireRole>
        }
      >
        <Route index element={<ProfilePage />} />
      </Route>

      <Route path="/" element={<RoleHome />} />
      <Route path="/instructor/*" element={<RoleHome />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}
