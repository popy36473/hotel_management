import { useTranslation } from 'react-i18next'
import { Check, UsersRound } from 'lucide-react'
import { formatVnd, splitAmenities } from '../../utils/format'

export function Price({ amount }: { amount: bigint }) {
  const { t, i18n } = useTranslation()
  return (
    <p className="price">
      <strong>{formatVnd(amount, i18n.language)}</strong>
      <span>{t('room.perNight')}</span>
    </p>
  )
}

export function Capacity({ count }: { count: number }) {
  const { t } = useTranslation()
  return (
    <span className="capacity">
      <UsersRound size={17} strokeWidth={1.5} aria-hidden="true" />
      {t('room.capacity', { count })}
    </span>
  )
}

export function Amenities({ value, highlights = false }: { value: string | null; highlights?: boolean }) {
  const { t } = useTranslation()
  const items = splitAmenities(value)
  if (!items.length) return <p className="body-copy">{t('room.noAmenities')}</p>
  if (highlights) {
    return (
      <p className="highlights">
        {items.slice(0, 3).join(' · ')}
        {items.length > 3 && <span> +{items.length - 3}</span>}
      </p>
    )
  }
  return (
    <ul className="amenity-list">
      {items.map((item, i) => <li key={i}><Check size={17} aria-hidden="true" />{item}</li>)}
    </ul>
  )
}
