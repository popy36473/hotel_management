import { Tooltip } from 'antd'
import {
  Brush, Grid2X2, BarChart3, BedDouble, CalendarDays, DoorOpen, House, LayoutDashboard,
  LogOut, ListChecks, ReceiptText, UserRound, Users, X, type LucideIcon,
} from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Brand } from '../common/Brand'
import { useAuth } from '../../hooks/useAuth'

type Item = [string, LucideIcon, string]
const groups: [string, Item[]][] = [
  ['overview', [['dashboard', LayoutDashboard, '/admin']]],
  ['people', [['accounts', Users, '/admin/users'], ['guests', UserRound, '/admin/guests']]],
  ['hotel', [['categories', BedDouble, '/admin/room-types'], ['rooms', DoorOpen, '/admin/rooms']]],
  ['operations', [['board', Grid2X2, '/receptionist'], ['housekeeping', Brush, '/receptionist/housekeeping'], ['bookings', CalendarDays, '/admin/bookings'], ['invoices', ReceiptText, '/admin/invoices']]],
  ['reports', [['revenue', BarChart3, '/admin/revenue'], ['reconciliation', ListChecks, '/admin/reconciliation']]],
]

export function AdminSidebar({ collapsed = false, close }: { collapsed?: boolean; close?: () => void }) {
  const { t } = useTranslation()
  const { user, logout, signingOut } = useAuth()
  return (
    <aside className={`admin-sidebar${collapsed ? ' compact' : ''}${close ? ' drawer-nav' : ''}`}>
      <div className="admin-brand">
        <Brand onClick={close} />
        {!collapsed && <span>{t(user?.role === 'RECEPTIONIST' ? 'auth.RECEPTIONIST' : 'admin.administration')}</span>}
        {close && <button type="button" onClick={close} aria-label={t('common.close')}><X size={18} /></button>}
      </div>
      <nav aria-label={t('nav.main')}>
        {groups.filter(([title]) => user?.role === 'ADMIN' || title === 'operations').map(([title, entries]) => (
          <div className="admin-group" key={title}>
            {!collapsed && <p>{t('admin.' + title)}</p>}
            {entries.map(([key, Icon, to]) => {
              const label = t(key === 'invoices' ? 'billing.title' : 'admin.' + key)
              return (
                <Tooltip key={key} title={collapsed ? label : null} placement="right">
                  <NavLink end={key !== 'invoices'} className="side-item" aria-label={label} to={to} onClick={close}>
                    <Icon size={19} strokeWidth={1.65} />{!collapsed && <span>{label}</span>}
                  </NavLink>
                </Tooltip>
              )
            })}
          </div>
        ))}
      </nav>
      <div className="admin-side-bottom">
        <Tooltip title={collapsed && t('admin.home')} placement="right">
          <Link to="/" className="side-item" aria-label={t('admin.home')} onClick={close}>
            <House size={18} />{!collapsed && t('admin.home')}
          </Link>
        </Tooltip>
        <Tooltip title={collapsed && t('auth.logout')} placement="right">
          <button className="side-item" onClick={logout} disabled={signingOut} aria-label={t('auth.logout')}>
            <LogOut size={18} />{!collapsed && t(signingOut ? 'auth.processing' : 'auth.logout')}
          </button>
        </Tooltip>
      </div>
    </aside>
  )
}
