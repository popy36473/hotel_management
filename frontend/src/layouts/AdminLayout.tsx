import { Suspense, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ConfigProvider, Drawer, Skeleton } from 'antd'
import en from 'antd/locale/en_US'
import vi from 'antd/locale/vi_VN'
import { useTranslation } from 'react-i18next'
import { AdminSidebar } from '../components/admin/AdminSidebar'
import { AdminHeader } from '../components/admin/AdminHeader'
import '../styles/admin.css'

const mobile = window.matchMedia('(max-width: 960px)')
function subscribe(change: () => void) {
  mobile.addEventListener('change', change)
  return () => mobile.removeEventListener('change', change)
}

export default function AdminLayout() {
  const { t, i18n } = useTranslation()
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const [open, setOpen] = useState(false)
  const narrow = useSyncExternalStore(subscribe, () => mobile.matches)
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [pathname])

  return (
    <ConfigProvider locale={i18n.language === 'en' ? en : vi}
      theme={{ token: {
        colorPrimary: '#b89564', colorText: '#222222', colorBorder: '#dfe2e7',
        fontFamily: "'Inter Variable', Arial, sans-serif", borderRadius: 6, controlHeight: 40,
      } }}>
      <div className={`admin-shell${collapsed && !narrow ? ' is-compact' : ''}`}>
        <a className="skip-link" href="#admin-content">{t('nav.skip')}</a>
        {narrow ? (
          <Drawer placement="left" size={276} open={open} onClose={() => setOpen(false)}
            closable={false} aria-label={t('nav.main')} styles={{ body: { padding: 0 } }}>
            <AdminSidebar close={() => setOpen(false)} />
          </Drawer>
        ) : <AdminSidebar collapsed={collapsed} />}
        <AdminHeader mobile={narrow} expanded={narrow ? open : !collapsed}
          toggle={() => narrow ? setOpen(!open) : setCollapsed(!collapsed)} />
        <main id="admin-content">
          <Suspense fallback={<Skeleton active />}><Outlet /></Suspense>
        </main>
      </div>
    </ConfigProvider>
  )
}
