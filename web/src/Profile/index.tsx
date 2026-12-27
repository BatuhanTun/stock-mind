import { useState } from 'react';
import { IdcardOutlined, LockOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Form, Input, Typography } from 'antd';
import { Navigate, useNavigate, useOutletContext } from 'react-router-dom';

import { ApiError, clearStoredAuth, type AuthUser } from '../api/auth';
import { changePassword, updateProfile, type ChangePasswordInput } from '../api/users';
import { useTranslation, type TranslationKey } from '../i18n';
import type { LayoutContext } from '../Layout';

const { Title, Paragraph } = Typography;
const profileLoginPath = '/login?redirect=%2Fprofile';

interface PasswordFormValues extends ChangePasswordInput {
  confirmPassword: string;
}

interface AccountFormValues {
  username: string;
}

function ProfileForms({ user, onUpdate }: { user: AuthUser; onUpdate: LayoutContext['updateCurrentUser'] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [accountForm] = Form.useForm<AccountFormValues>();
  const [savingAccount, setSavingAccount] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [accountMessage, setAccountMessage] = useState<TranslationKey>();
  const [passwordError, setPasswordError] = useState<TranslationKey>();

  const goToLogin = (notice: TranslationKey) => {
    clearStoredAuth();
    navigate(profileLoginPath, { replace: true, state: { notice } });
  };

  const saveAccount = async ({ username }: AccountFormValues) => {
    setSavingAccount(true);
    setAccountMessage(undefined);
    try {
      const updatedUser = await updateProfile(username.trim());
      accountForm.setFieldsValue({ username: updatedUser.username });
      onUpdate(updatedUser);
      setAccountMessage('profile.account.saved');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        goToLogin('profile.sessionExpired');
      } else {
        setAccountMessage('profile.account.error');
      }
    } finally {
      setSavingAccount(false);
    }
  };

  const savePassword = async ({ oldPassword, newPassword }: PasswordFormValues) => {
    setSavingPassword(true);
    setPasswordError(undefined);
    try {
      await changePassword({ oldPassword, newPassword });
      goToLogin('profile.password.saved');
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          goToLogin('profile.sessionExpired');
          return;
        }
        if (error.message === 'INVALID_CURRENT_PASSWORD') {
          setPasswordError('profile.password.invalidCurrent');
          return;
        }
        if (error.message === 'PASSWORD_UNCHANGED') {
          setPasswordError('profile.password.unchanged');
          return;
        }
        if (error.status === 409) {
          setPasswordError('profile.password.conflict');
          return;
        }
      }
      setPasswordError('profile.password.error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="workspace-page profile-page">
      <header className="page-heading">
        <Title level={2}>{t('profile.title')}</Title>
        <Paragraph>{t('profile.description')}</Paragraph>
      </header>

      <div className="profile-grid">
        <Card className="workspace-card profile-card">
          <section aria-labelledby="profile-account-title">
            <header className="profile-card-heading">
              <span className="profile-section-icon" aria-hidden="true">
                <IdcardOutlined />
              </span>
              <Title id="profile-account-title" level={4}>
                {t('profile.account.title')}
              </Title>
            </header>
            <Form<AccountFormValues>
              form={accountForm}
              name="profile-account"
              layout="vertical"
              requiredMark={false}
              initialValues={{ username: user.username }}
              disabled={savingAccount || savingPassword}
              onValuesChange={() => setAccountMessage(undefined)}
              onFinish={saveAccount}>
              <Form.Item label={t('users.fields.email')} htmlFor="profile-account-email">
                <Input id="profile-account-email" value={user.email} readOnly />
              </Form.Item>
              <Form.Item
                label={t('users.fields.username')}
                name="username"
                rules={[
                  { required: true, whitespace: true, message: t('users.validation.username') },
                  { max: 64, message: t('profile.account.usernameLength') },
                ]}>
                <Input autoComplete="username" />
              </Form.Item>
              {accountMessage && (
                <Alert
                  className="profile-alert"
                  type={accountMessage === 'profile.account.saved' ? 'success' : 'error'}
                  showIcon
                  title={t(accountMessage)}
                />
              )}
              <Button type="primary" htmlType="submit" loading={savingAccount}>
                {t('profile.account.save')}
              </Button>
            </Form>
          </section>
        </Card>

        <Card className="workspace-card profile-card">
          <section aria-labelledby="profile-password-title">
            <header className="profile-card-heading">
              <span className="profile-section-icon" aria-hidden="true">
                <LockOutlined />
              </span>
              <Title id="profile-password-title" level={4}>
                {t('profile.password.title')}
              </Title>
            </header>
            <Form<PasswordFormValues>
              name="profile-password"
              layout="vertical"
              requiredMark={false}
              disabled={savingAccount || savingPassword}
              onValuesChange={() => setPasswordError(undefined)}
              onFinish={savePassword}>
              <Form.Item
                label={t('profile.password.current')}
                name="oldPassword"
                rules={[{ required: true, message: t('profile.password.requiredCurrent') }]}>
                <Input.Password autoComplete="current-password" />
              </Form.Item>
              <Form.Item
                label={t('profile.password.new')}
                name="newPassword"
                dependencies={['oldPassword']}
                extra={t('profile.password.minimum')}
                rules={[
                  { required: true, message: t('profile.password.requiredNew') },
                  ({ getFieldValue }) => ({
                    validator: async (_, value?: string) => {
                      if (!value) return;
                      if (Array.from(value).length < 8) throw new Error(t('profile.password.minimum'));
                      if (new TextEncoder().encode(value).length > 72) {
                        throw new Error(t('profile.password.maximum'));
                      }
                      if (value === getFieldValue('oldPassword')) throw new Error(t('profile.password.unchanged'));
                    },
                  }),
                ]}>
                <Input.Password autoComplete="new-password" />
              </Form.Item>
              <Form.Item
                label={t('profile.password.confirm')}
                name="confirmPassword"
                dependencies={['newPassword']}
                rules={[
                  { required: true, message: t('profile.password.requiredConfirm') },
                  ({ getFieldValue }) => ({
                    validator: async (_, value?: string) => {
                      if (value && value !== getFieldValue('newPassword')) {
                        throw new Error(t('profile.password.mismatch'));
                      }
                    },
                  }),
                ]}>
                <Input.Password autoComplete="new-password" />
              </Form.Item>
              {passwordError && <Alert className="profile-alert" type="error" showIcon title={t(passwordError)} />}
              <div className="profile-password-actions">
                <Button type="primary" htmlType="submit" loading={savingPassword}>
                  {t('profile.password.save')}
                </Button>
                <Paragraph>{t('profile.password.signInAgain')}</Paragraph>
              </div>
            </Form>
          </section>
        </Card>
      </div>
    </div>
  );
}

export default function Profile() {
  const { currentUser, updateCurrentUser } = useOutletContext<LayoutContext>();
  if (!currentUser) return <Navigate to={profileLoginPath} replace />;
  return <ProfileForms key={currentUser.id} user={currentUser} onUpdate={updateCurrentUser} />;
}
