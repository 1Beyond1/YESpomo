import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Layout } from './components/Layout';
import { ToastContainer } from './components/Toast';
import { api, sessionSyncQueue } from './lib/api';
import { AuthPage } from './pages/AuthPage';
import { FocusPage } from './pages/FocusPage';
import { useAuthStore } from './store/useAuthStore';

const TasksPage = lazy(() =>
  import('./pages/TasksPage').then((m) => ({ default: m.TasksPage }))
);
const StatsPage = lazy(() =>
  import('./pages/StatsPage').then((m) => ({ default: m.StatsPage }))
);
const CompanionPage = lazy(() =>
  import('./pages/CompanionPage').then((m) => ({ default: m.CompanionPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const PageFallback: React.FC = () => (
  <div className="max-w-4xl mx-auto px-6 py-16 text-center text-sm text-[var(--ink-muted)]">
    正在载入页面…
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const ProtectedShell: React.FC = () => {
  const token = useAuthStore((s) => s.token);
  const setUser = useAuthStore((s) => s.setUser);
  const logout = useAuthStore((s) => s.logout);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .getMe()
      .then((res) => {
        if (!cancelled) {
          setUser(res.user);
          void sessionSyncQueue.flush();
        }
      })
      .catch(() => {
        if (!cancelled && !useAuthStore.getState().token) {
          logout();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, setUser, logout]);

  if (!token) {
    return <Navigate to="/auth" replace />;
  }

  return <Layout />;
};

const PublicAuthRoute: React.FC = () => {
  const token = useAuthStore((s) => s.token);
  if (token) {
    return <Navigate to="/" replace />;
  }
  return <AuthPage />;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/auth" element={<PublicAuthRoute />} />
            <Route element={<ProtectedShell />}>
              <Route path="/" element={<FocusPage />} />
              <Route path="/tasks" element={<TasksPage />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="/companion" element={<CompanionPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <ToastContainer />
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;
