import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Copy, Mail, MapPin, Phone, Share2 } from 'lucide-react'
import { hotel } from '../../constants/hotel'
import { useOverlay } from '../../stores/useOverlay'
import { Brand } from './Brand'

function Social() {
  const { t } = useTranslation()
  const [feedback, setFeedback] = useState('')
  const profiles = Object.entries(hotel.social).filter(([, url]) => Boolean(url))

  async function share() {
    const url = new URL('/', window.location.origin).href
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: hotel.name, url })
      } else {
        await navigator.clipboard.writeText(url)
        setFeedback('footer.copied')
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setFeedback('footer.copyFailed')
    }
  }

  return (
    <div className="footer-social">
      {profiles.map(([name, url]) => (
        <a key={name} href={url} target="_blank" rel="noreferrer">{t(`footer.${name}`)}</a>
      ))}
      <button type="button" onClick={share}>
        {typeof navigator.share === 'function' ? <Share2 size={16} /> : <Copy size={16} />}
        {t('footer.share')}
      </button>
      <span aria-live="polite">{feedback && t(feedback)}</span>
    </div>
  )
}

export function Footer() {
  const { t, i18n } = useTranslation()
  const open = useOverlay((state) => state.open)

  return (
    <footer id="contact" className="footer">
      <div className="container-page">
        <div className="footer-columns">
          <div>
            <Brand />
            <p>{t('footer.intro')}</p>
            <Social />
          </div>
          <div>
            <h2>{t('footer.explore')}</h2>
            <Link to="/rooms">{t('nav.rooms')}</Link>
            <Link to="/#amenities">{t('nav.amenities')}</Link>
            <Link to="/#about">{t('nav.about')}</Link>
            <Link to="/#gallery">{t('gallery.title')}</Link>
          </div>
          <div>
            <h2>{t('nav.contact')}</h2>
            <address>
              <p><MapPin size={17} />{hotel.address[i18n.language === 'en' ? 'en' : 'vi']}</p>
              <a href={`tel:${hotel.phone.replaceAll(' ', '')}`}><Phone size={16} />{hotel.phone}</a>
              <a href={`mailto:${hotel.email}`}><Mail size={16} />{hotel.email}</a>
            </address>
          </div>
          <div>
            <h2>{t('footer.policies')}</h2>
            {(['stayPolicy', 'bookingPolicy', 'privacy'] as const).map((id) => (
              <button type="button" key={id} onClick={() => open(id)}>{t(`dialogs.${id}.title`)}</button>
            ))}
          </div>
        </div>
        <div className="footer-bottom">
          <span>{t('footer.copyright', { year: new Date().getFullYear(), brand: hotel.name })}</span>
          <a href="#top">{t('footer.backTop')} <span aria-hidden="true">↑</span></a>
        </div>
      </div>
    </footer>
  )
}
