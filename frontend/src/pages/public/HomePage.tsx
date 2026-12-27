import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ConciergeBell, Dumbbell, Flower2, Utensils, Waves, Wifi } from 'lucide-react'
import { Hero } from '../../components/home/Hero'
import { RoomTypes } from '../../components/home/RoomTypes'
import { SearchBar } from '../../components/forms/SearchBar'
import { Photo } from '../../components/common/Photo'
import { Gallery } from '../../components/common/Gallery'
import { hotelAmenities } from '../../constants/hotel'
import { usePageTitle } from '../../hooks/usePageTitle'
import { useOverlay } from '../../stores/useOverlay'
import { roomsUrl } from '../../utils/roomSearch'

const amenityIcons = { pool: Waves, restaurant: Utensils, spa: Flower2, gym: Dumbbell, wifi: Wifi, reception: ConciergeBell }
const gallery = ['lobby', 'deluxe', 'pool', 'restaurant', 'exterior'] as const

export default function HomePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const open = useOverlay((state) => state.open)
  usePageTitle(t('nav.home'))

  return (
    <>
      <Hero />
      <div className="container-page hero-search">
        <SearchBar initial={{ arrival: '', departure: '', capacity: 2 }}
          onSearch={(stay) => navigate(roomsUrl(stay), { state: { focusResults: true } })} />
      </div>
      <section id="about" className="container-page section-space about-section">
        <div className="about-image">
          <Photo photo="lobby" alt={t('photos.lobby')} sizes="(max-width: 760px) 100vw, 54vw" />
        </div>
        <div className="about-text">
          <p className="eyebrow">{t('about.eyebrow')}</p>
          <h2 className="section-title">{t('about.title')}</h2>
          <p className="body-copy">{t('about.copy')}</p>
          <button className="text-action underline-action" type="button" onClick={() => open('about')} aria-haspopup="dialog">
            {t('about.action')}<ArrowRight size={18} strokeWidth={1.6} />
          </button>
        </div>
      </section>
      <RoomTypes />
      <section id="amenities" className="container-page section-space amenities-section">
        <div>
          <p className="eyebrow">{t('amenities.eyebrow')}</p>
          <h2 className="section-title">{t('amenities.title')}</h2>
          <ul className="hotel-amenities">
            {hotelAmenities.map((key) => {
              const Icon = amenityIcons[key]
              return (
                <li key={key}>
                  <Icon size={31} strokeWidth={1.3} aria-hidden="true" />
                  <span>{t(`amenities.${key}`)}</span>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="amenities-image">
          <Photo photo="spa" alt={t('photos.spa')} sizes="(max-width: 760px) 100vw, 50vw" />
        </div>
      </section>
      <section id="gallery" className="container-page gallery-section">
        <div className="section-header">
          <div>
            <p className="eyebrow">{t('gallery.eyebrow')}</p>
            <h2 className="section-title">{t('gallery.title')}</h2>
          </div>
        </div>
        <Gallery items={gallery.map((photo) => ({ photo, alt: t(`photos.${photo}`) }))} />
      </section>
    </>
  )
}
