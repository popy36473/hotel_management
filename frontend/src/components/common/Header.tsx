import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { ArrowUpRight, Menu, UserRound } from 'lucide-react'
import { LanguageSwitch } from './LanguageSwitch'
import { AccountMenu } from '../auth/AccountMenu'
import { useAuthStore } from '../../stores/authStore'
import { useOverlay } from '../../stores/useOverlay'
import { Brand } from './Brand'
import { Dialog } from './Dialog'

const navigation = [
  ['home', '/'],
  ['rooms', '/rooms'],
  ['amenities', '/#amenities'],
  ['about', '/#about'],
  ['contact', '/#contact'],
] as const

export function Header() {
  const { t } = useTranslation()
  const { pathname, key } = useLocation()
  const user = useAuthStore((state) => state.user)
  const { current, open, close } = useOverlay()
  const [scrolled, setScrolled] = useState(false)
  const [section, setSection] = useState('')
  const home = pathname === '/'

  useEffect(() => {
    function update() {
      setScrolled(window.scrollY > 24)
      const isAtEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 8
      const active = ['about', 'amenities'].find((id) => {
        const rect = document.getElementById(id)?.getBoundingClientRect()
        return rect && rect.top <= 140 && rect.bottom > 140
      })
      setSection(isAtEnd ? 'contact' : (active ?? ''))
    }
    const frame = requestAnimationFrame(update)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [pathname])

  const active = section || (home ? 'home' : pathname.startsWith('/rooms') ? 'rooms' : '')
  const links = navigation.map(([name, url]) => (
    <Link key={name} to={url} aria-current={active === name ? 'location' : undefined} onClick={() => {
      close()
      if (url === pathname) window.scrollTo({ top: 0 })
    }}>
      {t(`nav.${name}`)}
    </Link>
  ))
  const login = !user && (
    <Link to="/login" className="login-button" onClick={close}>
      <UserRound size={18} strokeWidth={1.6} aria-hidden="true" />{t('nav.login')}
    </Link>
  )
  const book = (
    <Link className="button header-book" to="/#search" onClick={close}>
      {t('nav.book')}<ArrowUpRight size={17} aria-hidden="true" />
    </Link>
  )

  return (
    <>
      <header className={`site-header${home && !scrolled ? ' transparent' : ''}`}>
        <div className="header-inner">
          <Brand />
          <nav className="desktop-nav" aria-label={t('nav.main')}>{links}</nav>
          <div className="header-actions">
            <LanguageSwitch />
            {user ? <AccountMenu key={key} /> : login}
            {book}
            <button
              type="button" className="menu-toggle icon-button"
              onClick={() => open('menu')} aria-expanded={current === 'menu'}
              aria-label={t('nav.menu')} aria-haspopup="dialog"
            ><Menu size={25} strokeWidth={1.5} aria-hidden="true" /></button>
          </div>
        </div>
      </header>
      {current === 'menu' && (
        <Dialog className="menu-dialog" title={t('nav.menu')} onClose={close}>
          <Brand onClick={close} />
          <nav aria-label={t('nav.main')}>{links}</nav>
          {login}
          {book}
        </Dialog>
      )}
    </>
  )
}
