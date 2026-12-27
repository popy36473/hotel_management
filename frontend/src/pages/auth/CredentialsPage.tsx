import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '../../hooks/usePageTitle'
import { CredentialsForm } from '../../components/auth/CredentialsForm'

export default function CredentialsPage({ registering = false }: { registering?: boolean }) {
  const { t } = useTranslation()
  const { state } = useLocation()
  usePageTitle(t(registering ? 'auth.register' : 'nav.login'))
  return (
    <div className="auth-panel">
      <span className="eyebrow">{t(registering ? 'auth.register' : 'nav.login')}</span>
      <h1>{t(registering ? 'auth.create' : 'auth.welcome')}</h1>
      <p className="auth-intro" role="status">{t(registering ? 'auth.createInfo'
        : state?.registered ? 'auth.registered' : 'auth.welcomeInfo')}</p>
      <CredentialsForm registering={registering} />
      <p className="auth-foot">{t(registering ? 'auth.haveAccount' : 'auth.needAccount')}{' '}
        <Link to={registering ? '/login' : '/register'} state={{ from: state?.from }}>
          {t(registering ? 'nav.login' : 'auth.register')}
        </Link>
      </p>
    </div>
  )
}
