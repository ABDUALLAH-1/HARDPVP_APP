import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { setLanguage } from '@hardpvp/ui';
import en from './en.json';
import ar from './ar.json';

export type DashboardLang = 'en' | 'ar';

const STORAGE_KEY = 'rockhard_lang';

export function applyDocumentLanguage(lang: DashboardLang): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, lang);
  }
}

export function getInitialLanguage(): DashboardLang {
  if (typeof localStorage !== 'undefined') {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  }
  return typeof navigator !== 'undefined' && navigator.language?.startsWith('ar') ? 'ar' : 'en';
}

const initialLang = getInitialLanguage();

// The staff pages come from the app, with their own Arabic. This runs before React hears about a new language.
setLanguage(initialLang);
i18n.on('languageChanged', (lang) => setLanguage(lang === 'ar' ? 'ar' : 'en'));

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ar: { translation: ar },
  },
  lng: initialLang,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

applyDocumentLanguage(initialLang);

export default i18n;
