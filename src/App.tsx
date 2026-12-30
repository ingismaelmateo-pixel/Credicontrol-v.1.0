import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './context/AuthContext';
import { sanitizePostLoginRedirect } from './utils/authValidation';
import { AppProvider } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { CardsPage } from './pages/CardsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { CalendarPage } from './pages/CalendarPage';
import { StatementsPage } from './pages/StatementsPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { IncomesPage } from './pages/IncomesPage';
import { ReservesPage } from './pages/ReservesPage';
import { ReportsPage } from './pages/ReportsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { GastosPage } from './pages/GastosPage';
import { UsuariosPage } from './pages/UsuariosPage';
import { LoansPage } from './pages/LoansPage';

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const location = useLocation();
  const redirectTo = sanitizePostLoginRedirect(
    (location.state as { from?: string } | null)?.from,
  );

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#EEF3FB] dark:bg-[#0B1528]">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-300">
          Cargando Mi Control Financiero...
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to={redirectTo} replace />;
  }

  return <>{children}</>;
}

function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/registro"
        element={
          <PublicOnlyRoute>
            <RegisterPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/recuperar-contrasena"
        element={
          <PublicOnlyRoute>
            <ForgotPasswordPage />
          </PublicOnlyRoute>
        }
      />

      {/* Protected Application Routes */}
      <Route
        path="/"
        element={
          <ProtectedLayout>
            <DashboardPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/tarjetas"
        element={
          <ProtectedLayout>
            <CardsPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/consumos"
        element={
          <ProtectedLayout>
            <ExpensesPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/pagos"
        element={
          <ProtectedLayout>
            <PaymentsPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/prestamos"
        element={
          <ProtectedLayout>
            <LoansPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/calendario"
        element={
          <ProtectedLayout>
            <CalendarPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/estados-de-cuenta"
        element={
          <ProtectedLayout>
            <StatementsPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/ingresos"
        element={
          <ProtectedLayout>
            <IncomesPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/presupuestos"
        element={
          <ProtectedLayout>
            <BudgetsPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/reservas"
        element={
          <ProtectedLayout>
            <ReservesPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/reportes"
        element={
          <ProtectedLayout>
            <ReportsPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/notificaciones"
        element={
          <ProtectedLayout>
            <NotificationsPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/configuracion"
        element={
          <ProtectedLayout>
            <SettingsPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/gastos"
        element={
          <ProtectedLayout>
            <GastosPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/usuarios"
        element={
          <ProtectedLayout>
            <UsuariosPage />
          </ProtectedLayout>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <AppProvider>
            <AppRoutes />
            <Toaster position="top-right" richColors closeButton />
          </AppProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
