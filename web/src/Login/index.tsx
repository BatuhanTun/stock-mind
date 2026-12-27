import { useState } from 'react';
import { ArrowRightOutlined, CheckOutlined, LockOutlined, MailOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, Form, Input, Segmented, Typography } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';

import { AUTH_STORAGE_KEY, ApiError, login, type LoginCredentials, type LoginResponse } from '../api/auth';
import { useTranslation, type Locale, type TranslationFunction, type TranslationKey } from '../i18n';

const { Paragraph, Text, Title } = Typography;

interface LoginFormValues extends LoginCredentials {
  remember: boolean;
}

const getLoginError = (error: unknown, t: TranslationFunction) => {
  if (error instanceof ApiError) {
    if (error.status === 401) return t('login.error.invalidCredentials');
    if (error.status >= 500) return t('login.error.server');
    return t('login.error.invalidInput');
  }

  return t('login.error.network');
};

const saveSession = (response: LoginResponse, remember: boolean) => {
  const storage = remember ? localStorage : sessionStorage;
  const unusedStorage = remember ? sessionStorage : localStorage;

  unusedStorage.removeItem(AUTH_STORAGE_KEY);
  storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(response));
};

function Login() {
  const navigate = useNavigate();
  const notice = useLocation().state?.notice;
  const { locale, setLocale, t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleSubmit = async ({ email, password, remember }: LoginFormValues) => {
    setSubmitting(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const response = await login({ email: email.trim(), password });
      saveSession(response, remember);

      const redirectPath = new URLSearchParams(window.location.search).get('redirect');
      if (redirectPath?.startsWith('/') && !redirectPath.startsWith('//')) {
        setSuccessMessage(t('login.success.redirecting'));
        window.setTimeout(() => navigate(redirectPath), 500);
      } else {
        setSuccessMessage(t('login.success.ready', { username: response.user.username }));
        window.setTimeout(() => navigate('/products'), 500);
      }
    } catch (error) {
      setErrorMessage(getLoginError(error, t));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="page-shell">
      <section className="login-panel" aria-labelledby="login-title">
        <div className="topbar">
          <a className="brand" href="/" aria-label={t('login.brandAriaLabel')}>
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 36 36">
                <path d="M8 26V16m10 10V9m10 17V13" />
                <path d="m6 12 8-5 7 4 9-7" />
              </svg>
            </span>
            <span>
              Stock<span>Mind</span>
            </span>
          </a>
          <Segmented
            size="small"
            aria-label={t('language.label')}
            value={locale}
            options={[
              { label: 'TR', value: 'tr' },
              { label: 'EN', value: 'en' },
            ]}
            onChange={(value) => setLocale(value as Locale)}
          />
        </div>

        <div className="form-wrap">
          <div className="eyebrow">
            <span /> {t('login.eyebrow')}
          </div>
          <Title id="login-title" level={1}>
            {t('login.title')}
          </Title>
          <Paragraph className="intro">{t('login.description')}</Paragraph>

          <Form<LoginFormValues>
            name="login"
            layout="vertical"
            initialValues={{ remember: false }}
            requiredMark={false}
            onFinish={handleSubmit}
            onValuesChange={() => {
              setErrorMessage('');
              setSuccessMessage('');
            }}>
            <Form.Item
              label={t('login.email.label')}
              name="email"
              normalize={(value: string) => value.trimStart()}
              rules={[
                { required: true, message: t('login.email.required') },
                { type: 'email', message: t('login.email.invalid') },
              ]}>
              <Input
                size="large"
                prefix={<MailOutlined />}
                placeholder={t('login.email.placeholder')}
                autoComplete="email"
                inputMode="email"
              />
            </Form.Item>

            <Form.Item
              label={t('login.password.label')}
              name="password"
              rules={[{ required: true, message: t('login.password.required') }]}>
              <Input.Password
                size="large"
                prefix={<LockOutlined />}
                placeholder={t('login.password.placeholder')}
                autoComplete="current-password"
              />
            </Form.Item>

            <Form.Item name="remember" valuePropName="checked" className="remember-item">
              <Checkbox>{t('login.remember')}</Checkbox>
            </Form.Item>

            {!errorMessage && !successMessage && notice === 'profile.password.saved' && (
              <Alert showIcon type="success" title={t(notice)} className="form-alert" />
            )}
            {!errorMessage && !successMessage && notice === 'profile.sessionExpired' && (
              <Alert showIcon type="warning" title={t(notice)} className="form-alert" />
            )}
            {errorMessage && <Alert showIcon type="error" message={errorMessage} className="form-alert" />}
            {successMessage && <Alert showIcon type="success" message={successMessage} className="form-alert" />}

            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={submitting}
              iconPosition="end"
              icon={<ArrowRightOutlined />}
              className="submit-button">
              {submitting ? t('login.submitting') : t('login.submit')}
            </Button>
          </Form>
        </div>

        <footer>{t('login.footer', { year: new Date().getFullYear() })}</footer>
      </section>

      <aside className="visual-panel" aria-label={t('login.visual.ariaLabel')}>
        <div className="visual-copy">
          <div className="status-pill">
            <span /> {t('login.visual.status')}
          </div>
          <Title level={2}>
            {t('login.visual.title.first')}
            <br /> <em>{t('login.visual.title.emphasis')}</em> {t('login.visual.title.last')}
          </Title>
          <Paragraph>{t('login.visual.description')}</Paragraph>
        </div>

        <div className="dashboard-card">
          <div className="card-topline">
            <div>
              <Text>{t('login.visual.stockValue')}</Text>
              <strong>₺2.481.650</strong>
            </div>
            <span className="trend">↗ %12,4</span>
          </div>
          <div className="chart" aria-hidden="true">
            <svg viewBox="0 0 520 150" preserveAspectRatio="none">
              <defs>
                <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#82e9b4" stopOpacity=".32" />
                  <stop offset="1" stopColor="#82e9b4" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path className="grid" d="M0 25h520M0 75h520M0 125h520" />
              <path
                className="area"
                d="M0 125C45 120 52 94 96 101s54-30 95-20 52-4 82-27 45 14 78 3 42-35 79-25 51-12 90-21v139H0Z"
              />
              <path
                className="line"
                d="M0 125C45 120 52 94 96 101s54-30 95-20 52-4 82-27 45 14 78 3 42-35 79-25 51-12 90-21"
              />
              <circle cx="430" cy="32" r="5" />
            </svg>
          </div>
          <div className="chart-labels">
            {(
              ['months.jun', 'months.jul', 'months.aug', 'months.sep', 'months.oct', 'months.nov'] as TranslationKey[]
            ).map((month) => (
              <span key={month}>{t(month)}</span>
            ))}
          </div>
        </div>

        <div className="floating-card stock-card">
          <span className="floating-icon">↓</span>
          <div>
            <small>{t('login.visual.criticalStock')}</small>
            <strong>{t('login.visual.products')}</strong>
          </div>
          <span className="badge">{t('login.visual.check')}</span>
        </div>

        <div className="floating-card order-card">
          <span className="floating-icon check">
            <CheckOutlined />
          </span>
          <div>
            <small>{t('login.visual.todayOperations')}</small>
            <strong>{t('login.visual.movements')}</strong>
          </div>
        </div>
      </aside>
    </main>
  );
}

export default Login;
