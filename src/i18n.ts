import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import hi from './locales/hi.json';
import kn from './locales/kn.json';

const savedLang = (() => {
  try {
    const raw = localStorage.getItem('suraksha-app-store');
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed?.state?.language || 'en';
    }
  } catch {
    // ignore storage errors
  }
  return 'en';
})();

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
    kn: { translation: kn },
  },
  lng: savedLang,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
