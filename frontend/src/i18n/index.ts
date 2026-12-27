import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import vi from './locales/vi.json'
import en from './locales/en.json'

export const languages = ['vi', 'en'] as const
export type Language = (typeof languages)[number]
const storageKey = 'luxury-hotel.language'

function initialLanguage(): Language {
  try {
    return localStorage.getItem(storageKey) === 'en' ? 'en' : 'vi'
  } catch {
    return 'vi'
  }
}

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language
  try {
    localStorage.setItem(storageKey, language)
  } catch {
    // A browser with storage disabled can still switch languages in this tab.
  }
})

void i18n.use(initReactI18next).init({
  lng: initialLanguage(),
  supportedLngs: [...languages],
  fallbackLng: 'vi',
  resources: { vi: { translation: vi }, en: { translation: en } },
  interpolation: { escapeValue: false },
  returnNull: false,
})

export default i18n
