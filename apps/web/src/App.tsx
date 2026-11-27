import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Layout } from './components/Layout';
import { ToastContainer } from './components/Toast';
import { api, sessionSyncQueue } from './lib/api';
import { AuthPage } from './pages/AuthPage';
import { CompanionPage } from './pages/CompanionPage';
import { FocusPage } from './pages/FocusPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatsPage } from './pages/StatsPage';
import { TasksPage } from './pages/TasksPage';
import { useAuthStore } from './store/useAuthStore';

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
        <ToastContainer />
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;
