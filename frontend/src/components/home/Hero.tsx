import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { hotel } from '../../constants/hotel'
import { Photo } from '../common/Photo'

const slides = ['resort', 'pool', 'exterior'] as const

export function Hero() {
  const { t } = useTranslation()
  const reduced = useReducedMotion()
  const [index, setIndex] = useState(0)
  const photo = slides[index]
  function step(direction: number) {
    setIndex((prev) => (prev + direction + slides.length) % slides.length)
  }

  return (
    <section className="hero" aria-label={t('hero.label')}>
      <motion.div className="hero-photo" key={photo} initial={{ opacity: index === 0 ? 1 : 0.75 }}
        animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : 0.45 }}>
        <Photo photo={photo} alt={t(`photos.${photo}`)} priority />
      </motion.div>
      <div className="hero-content">
        <p className="hero-kicker">{hotel.name}</p>
        <h1><Trans i18nKey="hero.title" components={{ em: <em /> }} /></h1>
        <p className="hero-description">{t('hero.description')}</p>
        <div className="hero-buttons">
          <Link className="button button-outline" to="/rooms">{t('hero.explore')}</Link>
          <Link className="button button-gold" to="/#search">{t('hero.book')}<ArrowRight size={18} strokeWidth={1.6} /></Link>
        </div>
      </div>
      <button type="button" className="circle-control hero-control previous" aria-label={t('gallery.prev')} onClick={() => step(-1)}>
        <ChevronLeft size={23} strokeWidth={1.5} />
      </button>
      <button type="button" className="circle-control hero-control next" aria-label={t('gallery.next')} onClick={() => step(1)}>
        <ChevronRight size={23} strokeWidth={1.5} />
      </button>
      <div className="slide-dots">
        {slides.map((name, i) => (
          <button type="button" key={name} aria-label={t(`photos.${name}`)} aria-pressed={index === i} onClick={() => setIndex(i)} />
        ))}
      </div>
    </section>
  )
}
