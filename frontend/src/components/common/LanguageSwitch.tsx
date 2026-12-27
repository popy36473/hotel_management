import { useTranslation } from 'react-i18next'
import { languages } from '../../i18n'

export function LanguageSwitch() {
  const { t, i18n } = useTranslation()
  return (
    <div className="language" role="group" aria-label={t('nav.language')}>
      {languages.map((lang) => (
        <button
          type="button"
          key={lang}
          lang={lang}
          aria-pressed={i18n.language === lang}
          aria-label={t(`nav.${lang}`)}
          onClick={() => void i18n.changeLanguage(lang)}
        >{lang.toUpperCase()}</button>
      ))}
    </div>
  )
}
