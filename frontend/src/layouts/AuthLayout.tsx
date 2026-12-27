import { Link, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import { Brand } from '../components/common/Brand'
import { LanguageSwitch } from '../components/common/LanguageSwitch'
import { Photo } from '../components/common/Photo'

export function AuthLayout() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const photo = pathname === '/register' ? 'lobby' : 'deluxe'
  return (
    <main className="auth-layout">
      <aside className="auth-visual">
        <Photo photo={photo} alt={t('photos.' + photo)} sizes="55vw" priority />
        <Brand />
        <div className="auth-story">
          <span className="eyebrow">{t('hero.label')}</span>
          <h2>{t('auth.story')}</h2>
          <p>{t('hero.description')}</p>
        </div>
      </aside>
      <section className="auth-side">
        <div className="auth-toolbar">
          <Link to="/" className="text-action"><ArrowLeft size={17} />{t('nav.home')}</Link>
          <LanguageSwitch />
        </div>
        <Outlet />
      </section>
    </main>
  )
}
