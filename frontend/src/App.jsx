import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoadingSpinner } from './components/ui/Components';
import MobilePullToRefresh from './components/shared/MobilePullToRefresh';

const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const VerifyLetterPage = lazy(() => import('./pages/public/VerifyLetterPage'));
const StudentPortal = lazy(() => import('./pages/student/StudentPortal'));
const TeacherPortal = lazy(() => import('./pages/teacher/TeacherPortal'));
const AdminPortal = lazy(() => import('./pages/admin/AdminPortal'));
const SuperAdminPortal = lazy(() => import('./pages/superadmin/SuperAdminPortal'));

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F8FD]">
      <LoadingSpinner />
    </div>
  );
}

function homeRouteForRole(role) {
  if (role === 'student') return '/student';
  if (role === 'teacher') return '/teacher';
  if (role === 'admin') return '/admin';
  if (role === 'super_admin') return '/superadmin';
  return '/login';
}

function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F8FD]">
        <LoadingSpinner />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={homeRouteForRole(user.role)} replace />;
  }
  return children;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F8FD]">
        <LoadingSpinner />
      </div>
    );
  }
  return <Navigate to={user ? homeRouteForRole(user.role) : '/login'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <MobilePullToRefresh />
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify" element={<VerifyLetterPage />} />
            <Route
              path="/student/*"
              element={
                <ProtectedRoute roles={['student']}>
                  <StudentPortal />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/*"
              element={
                <ProtectedRoute roles={['teacher']}>
                  <TeacherPortal />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/*"
              element={
                <ProtectedRoute roles={['admin', 'super_admin']}>
                  <AdminPortal />
                </ProtectedRoute>
              }
            />
            <Route
              path="/superadmin/*"
              element={
                <ProtectedRoute roles={['super_admin']}>
                  <SuperAdminPortal />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
