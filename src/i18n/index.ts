import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import km from './locales/km.json';

const savedLanguage =
  typeof window !== 'undefined'
    ? localStorage.getItem('qr_ticket_lang') || import.meta.env.VITE_DEFAULT_LANGUAGE || 'en'
    : 'en';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    km: { translation: km },
  },
  lng: savedLanguage,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;

