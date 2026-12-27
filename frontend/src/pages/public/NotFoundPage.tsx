import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { usePageTitle } from '../../hooks/usePageTitle'

export default function NotFoundPage({ forbidden = false }: { forbidden?: boolean }) {
  const { t } = useTranslation()
  const title = t(forbidden ? 'errors.restricted' : 'errors.page')
  usePageTitle(title)
  return (
    <div className="container-page not-found">
      <p className="eyebrow">{forbidden ? 403 : 404}</p>
      <h1 className="section-title">{title}</h1>
      <Link className="button button-dark" to="/">{t('nav.home')}</Link>
    </div>
  )
}
