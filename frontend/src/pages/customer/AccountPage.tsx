import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, KeyRound, Landmark, LogOut, ReceiptText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Loading, QueryError } from '../../components/common/QueryState'
import { useAuth } from '../../hooks/useAuth'
import { usePageTitle } from '../../hooks/usePageTitle'
import { fetchAccount } from '../../services/auth/session'
import { useAuthStore } from '../../stores/authStore'
import { Photo } from '../../components/common/Photo'

export default function AccountPage({ staff = false }: { staff?: boolean }) {
  const { t } = useTranslation()
  const { user, logout, signingOut } = useAuth()
  const generation = useAuthStore((s) => s.generation)
  const account = useQuery({
    queryKey: ['account', generation],
    queryFn: ({ signal }) => fetchAccount(signal),
    enabled: !staff && !!user,
  })
  const title = t(staff ? 'auth.' + user?.role + 'Home' : 'auth.account')
  usePageTitle(title)
  if (!user) return null
  return (
    <section className="container-page profile-page">
      <div className="profile-panel">
        <div className="profile-photo"><Photo photo="lobby" alt={t('photos.lobby')} priority sizes="40vw" /></div>
        <div className="profile-content">
          <span className="eyebrow">{t(staff ? 'auth.hello' : 'auth.profile')}</span>
          <h1>{title}</h1>
          {!staff && account.isPending ? <Loading count={1} /> : !staff && account.error
            ? <QueryError error={account.error} retry={account.refetch} compact /> : (
              <div className="profile-person">
                <span className="avatar" aria-hidden="true">{user.email[0].toUpperCase()}</span>
                <dl>
                  <dt>{t('auth.email')}</dt><dd>{user.email}</dd>
                  <dt>{t('auth.role')}</dt><dd>{t('auth.' + user.role)}</dd>
                  {!staff && <><dt>{t('auth.id')}</dt><dd>{user.id}</dd></>}
                </dl>
              </div>
            )}
          <div className="profile-actions">
            {user.role === 'CUSTOMER' && <Link className="button button-dark" to="/bookings">
              <CalendarDays size={17} />{t('booking.mine')}
            </Link>}
            {user.role === 'CUSTOMER' && <Link className="text-action" to="/bookings/invoices">
              <ReceiptText size={17} />{t('booking.invoices')}
            </Link>}
            {user.role === 'CUSTOMER' && <Link className="text-action" to="/bookings/refunds">
              <Landmark size={17} />{t('refund.page')}
            </Link>}
            {staff && <Link className="button button-dark" to="/admin/invoices">{t('billing.title')}</Link>}
            {staff ? <Link className="button button-dark" to="/"><ArrowLeft size={17} />{t('nav.home')}</Link>
              : <Link className="button button-dark" to="/account/change-password"><KeyRound size={17} />{t('auth.change')}</Link>}
            <button className="text-action" disabled={signingOut} onClick={logout}>
              <LogOut size={17} />{t(signingOut ? 'auth.processing' : 'auth.logout')}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
