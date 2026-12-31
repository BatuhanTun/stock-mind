import { useEffect, useState } from 'react';
import { Button, Result, Spin } from 'antd';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { ApiError, ensureSession, SESSION_EXPIRED } from './api/auth';
import { useTranslation } from './i18n';
import Layout from './Layout';
import Login from './Login';
import Products from './Products';
import Profile from './Profile';
import Users from './Users';

function ProtectedLayout() {
  const { pathname, search, hash } = useLocation();
  const { t } = useTranslation();
  const [status, setStatus] = useState<'loading' | 'ready' | 'expired' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    const onExpired = () => setStatus('expired');
    window.addEventListener(SESSION_EXPIRED, onExpired);
    ensureSession().then(
      () => {
        if (active) setStatus('ready');
      },
      (error) => {
        if (active) setStatus(error instanceof ApiError && error.status === 401 ? 'expired' : 'error');
      }
    );
    return () => {
      active = false;
      window.removeEventListener(SESSION_EXPIRED, onExpired);
    };
  }, [pathname]);

  if (status === 'loading') return <Spin fullscreen />;
  if (status === 'error') {
    return (
      <Result
        status="warning"
        title={t('session.refreshError')}
        extra={<Button onClick={() => window.location.reload()}>{t('session.retry')}</Button>}
      />
    );
  }
  if (status === 'ready') return <Layout />;

  const destination = pathname + search + hash;
  const loginPath = destination === '/products' ? '/login' : `/login?redirect=${encodeURIComponent(destination)}`;
  return <Navigate to={loginPath} replace />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedLayout />}>
          <Route path="/users" element={<Users />} />
          <Route path="/products" element={<Products />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
        <Route path="/" element={<Navigate to="/products" replace />} />
        <Route path="*" element={<Navigate to="/products" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
