import { useState } from 'react';
import { AppstoreOutlined, RightOutlined, SettingOutlined, TeamOutlined } from '@ant-design/icons';
import { Layout as AntLayout, Menu, Segmented, Typography } from 'antd';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';

import { getStoredAuth, updateStoredUser, type AuthUser } from '../api/auth';
import { useTranslation, type Locale } from '../i18n';

const { Content, Sider } = AntLayout;
const { Text } = Typography;

export interface LayoutContext {
  currentUser?: AuthUser;
  updateCurrentUser: (user: AuthUser) => void;
}

function Layout() {
  const [collapsed, setCollapsed] = useState(false);
  const { locale, setLocale, t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState(() => getStoredAuth()?.user);

  const updateCurrentUser = (user: AuthUser) => {
    updateStoredUser(user);
    setCurrentUser(user);
  };

  const menuItems = [
    { key: '/products', icon: <AppstoreOutlined />, label: t('navigation.products') },
    { key: '/users', icon: <TeamOutlined />, label: t('navigation.users') },
  ];

  return (
    <AntLayout className="app-layout">
      <Sider
        className="app-sider"
        width={248}
        collapsedWidth={76}
        breakpoint="lg"
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}>
        <Link className="sider-brand" to="/products" aria-label={t('navigation.home')}>
          <span className="sider-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 36 36">
              <path d="M8 26V16m10 10V9m10 17V13" />
              <path d="m6 12 8-5 7 4 9-7" />
            </svg>
          </span>
          {!collapsed && (
            <span className="sider-brand-name">
              Stock<span>Mind</span>
            </span>
          )}
        </Link>

        <Menu
          className="sider-menu"
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />

        {!collapsed && (
          <div className="sider-language">
            <Segmented
              block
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
        )}

        {currentUser && (
          <NavLink
            to="/profile"
            className={`sider-user${collapsed ? ' sider-user-collapsed' : ''}`}
            aria-label={t('navigation.profile')}
            title={t('navigation.profile')}>
            <SettingOutlined className="sider-user-icon" aria-hidden="true" />
            {!collapsed && (
              <>
                <span className="sider-user-copy">
                  <Text className="sider-user-name">{t('navigation.profile')}</Text>
                  <Text className="sider-user-email">{currentUser.username}</Text>
                </span>
                <RightOutlined className="sider-user-arrow" aria-hidden="true" />
              </>
            )}
          </NavLink>
        )}
      </Sider>

      <AntLayout>
        <Content className="app-content">
          <Outlet context={{ currentUser, updateCurrentUser } satisfies LayoutContext} />
        </Content>
      </AntLayout>
    </AntLayout>
  );
}

export default Layout;
