import React from 'react';
import ReactDOM from 'react-dom/client';
import { ConfigProvider } from 'antd';
import 'antd/dist/reset.css';

import App from './App';
import { I18nProvider } from './i18n';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <I18nProvider>
      <ConfigProvider
        theme={{
          token: {
            colorPrimary: '#157a53',
            colorText: '#10211b',
            colorTextSecondary: '#65726d',
            colorBorder: '#dfe5e2',
            borderRadius: 12,
            controlHeightLG: 54,
            fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
          },
          components: {
            Button: { primaryShadow: '0 10px 24px rgba(21, 122, 83, 0.22)' },
            Input: { activeShadow: '0 0 0 4px rgba(21, 122, 83, 0.1)' },
          },
        }}>
        <App />
      </ConfigProvider>
    </I18nProvider>
  </React.StrictMode>
);
