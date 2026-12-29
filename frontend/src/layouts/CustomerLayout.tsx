
import { useRefunds } from '../services/booking/refunds'
import { formatVnd } from '../utils/format'
import { useState, useLayoutEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Header } from '../components/common/Header'
import { Footer } from '../components/common/Footer'
import { Dialog } from '../components/common/Dialog'
import { useOverlay } from '../stores/useOverlay'
import { hotel } from '../constants/hotel'

function RefundNotice() {
  const { t, i18n } = useTranslation()
  const { data } = useRefunds()
  const { pathname } = useLocation()
  const [hidden,setHidden] = useState<string[]>([])
  const item = data?.find(v => ['missing','done'].includes(v.status) &&
    pathname !== '/bookings/' + v.bookingId && !hidden.includes(v.bookingId + v.status))
  if (!item || pathname === '/bookings/refunds') return null
  return <aside role="status" className="refund-notice">
    <Link to={'/bookings/' + item.bookingId}>
      <strong>{formatVnd(item.amount,i18n.language)} · #{item.bookingId.slice(0,8).toUpperCase()}</strong>
      {t('refund.' + item.status)} →
    </Link>
    <button aria-label={t('common.close')} onClick={() => setHidden([...hidden,item.bookingId + item.status])}>×</button>
  </aside>
}

function HotelDialog() {
  const { t } = useTranslation()
  const { current, close } = useOverlay()
  if (!current || current === 'menu') return null
  const title = t(`dialogs.${current}.title`)
  const browse = current === 'about'
  return (
    <Dialog title={title} onClose={close} className="info-dialog">
      <p className="eyebrow">{hotel.name}</p>
      <h2 className="section-title">{title}</h2>
      <p className="body-copy">{t(`dialogs.${current}.body`)}</p>
      {browse ? (
        <Link to="/rooms" onClick={close} className="text-action">
          {t('common.viewRooms')}<ArrowRight size={17} />
        </Link>
      ) : (
        <button type="button" onClick={close} className="button button-dark">{t('common.close')}</button>
      )}
    </Dialog>
  )
}

export function CustomerLayout() {
  const { pathname, hash, key } = useLocation()
  const { t } = useTranslation()

  useLayoutEffect(() => {
    if (!hash) {
      if (pathname === '/') window.scrollTo({ top: 0 })
      return
    }
    const target = document.getElementById(hash.slice(1))
    if (target) {
      target.scrollIntoView({ block: hash === '#search' ? 'center' : 'start' })
      if (hash === '#search') target.querySelector('button')?.focus({ preventScroll: true })
    }
  }, [pathname, hash, key])

  useLayoutEffect(() => {
    if (pathname !== '/') window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])

  return (
    <div id="top">
      <a href="#main-content" className="skip-link">{t('nav.skip')}</a>
      <Header />
      <main id="main-content" className={pathname === '/' ? 'home' : 'inner-page'}>
        <Outlet />
      </main>
      <RefundNotice />
      <Footer />
      <HotelDialog />
    </div>
  )
}
