import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import en from './locales/en.json';
import tr from './locales/tr.json';

export type Locale = 'en' | 'tr';
export type TranslationKey = keyof typeof tr;
export type TranslationFunction = (key: TranslationKey, variables?: Record<string, string | number>) => string;

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: TranslationFunction;
}

const translations: Record<Locale, Record<TranslationKey, string>> = { en, tr };
const STORAGE_KEY = 'stockmind.locale';
const I18nContext = createContext<I18nContextValue | null>(null);

const getInitialLocale = (): Locale => {
  const storedLocale = localStorage.getItem(STORAGE_KEY);
  if (storedLocale === 'en' || storedLocale === 'tr') return storedLocale;
  return navigator.language.toLowerCase().startsWith('tr') ? 'tr' : 'en';
};

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(getInitialLocale);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, locale);
    document.documentElement.lang = locale;
    document.title = translations[locale]['app.title'];
  }, [locale]);

  const value = useMemo<I18nContextValue>(() => {
    const t: TranslationFunction = (key, variables = {}) =>
      translations[locale][key].replace(/\{\{(\w+)\}\}/g, (_, variable: string) => String(variables[variable] ?? ''));

    return { locale, setLocale, t };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useTranslation = () => {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useTranslation must be used within I18nProvider');
  return context;
};
