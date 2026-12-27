import { ChevronRight, Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Link, useLocation, useMatch } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { AccountMenu } from '../auth/AccountMenu'
import { LanguageSwitch } from '../common/LanguageSwitch'

interface Props {
  expanded: boolean
  mobile: boolean
  toggle: () => void
}

const sections: Record<string, string> = {
  users: 'admin.accounts',
  guests: 'admin.guests',
  'room-types': 'admin.categories',
  rooms: 'admin.rooms',
  bookings: 'admin.bookings',
  invoices: 'admin.invoices',
  revenue: 'admin.revenue',
  reconciliation: 'admin.reconciliation',
}

export function AdminHeader({ mobile, expanded, toggle }: Props) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const section = useMatch('/admin/:section/*')?.params.section
  const desk = useAuth().user?.role === 'RECEPTIONIST'
  const board = useMatch('/receptionist/:tab?')
  const page = board ? (board.params.tab ? 'admin.housekeeping' : 'admin.board') : sections[section?.toLowerCase() ?? ''] ?? 'admin.dashboard'
  const Icon = mobile ? Menu : expanded ? PanelLeftClose : PanelLeftOpen
  return (
    <header className="admin-header">
      <button className="icon-button" type="button" onClick={toggle} aria-expanded={expanded}
        aria-label={t(expanded ? 'admin.collapse' : 'admin.expand')}>
        <Icon size={20} strokeWidth={1.65} />
      </button>
      <nav aria-label={t('admin.breadcrumb')} className="admin-crumbs">
        <Link to={desk ? "/receptionist" : "/admin"}>{t(desk ? "auth.RECEPTIONIST" : "admin.administration")}</Link>
        <ChevronRight size={14} />
        <span aria-current="page">{t(page)}</span>
      </nav>
      <LanguageSwitch />
      <AccountMenu key={pathname} admin />
    </header>
  )
}
