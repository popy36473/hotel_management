import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ChevronDown, House, KeyRound, Landmark, LayoutGrid, LogOut, UserRound } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { landing } from '../../utils/authRoutes'

export function AccountMenu({ admin = false }: { admin?: boolean }) {
  const { t } = useTranslation()
  const { user, signingOut, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  if (!user) return null
  return (
    <div className="account-menu" ref={root}>
      <button ref={trigger} className="avatar-trigger" aria-expanded={open} aria-label={t('auth.account')}
        onClick={() => setOpen(!open)}>
        <span className="avatar">{user.email[0].toUpperCase()}</span>
        {admin && <span className="admin-identity"><strong>{user.email}</strong><span>{user.role}</span></span>}
        <ChevronDown size={14} />
      </button>
      {open && <div className="account-popover" onClick={() => setOpen(false)}>
        <div><strong>{user.email}</strong><span>{t('auth.' + user.role)}</span></div>
        {!admin && user.role !== 'CUSTOMER' && <Link to={landing[user.role]}><LayoutGrid />{t('auth.' + user.role + 'Home')}</Link>}
        <Link to="/account"><UserRound />{t('auth.account')}</Link>
        {user.role === 'CUSTOMER' && <Link to="/bookings/refunds"><Landmark />{t('refund.page')}</Link>}
        <Link to="/account/change-password"><KeyRound />{t('auth.change')}</Link>
        {admin && <Link to="/"><House />{t('admin.home')}</Link>}
        <button onClick={logout} disabled={signingOut}><LogOut />{t(signingOut ? 'auth.processing' : 'auth.logout')}</button>
      </div>}
    </div>
  )
}
