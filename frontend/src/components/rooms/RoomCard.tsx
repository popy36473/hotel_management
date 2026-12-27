import { useTranslation } from 'react-i18next'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { AvailableRoom, RoomType } from '../../types/room'
import { roomPhoto } from '../../utils/photos'
import { Photo } from '../common/Photo'
import { Amenities, Capacity, Price } from './RoomInfo'

type CardProps =
  | { item: RoomType; viewType: (type: RoomType) => void; to?: never }
  | { item: AvailableRoom; to: string; viewType?: never }

export function RoomCard(props: CardProps) {
  const { item } = props
  const { t } = useTranslation()
  const type = 'name' in item ? item.name : item.roomType
  const room = 'roomNumber' in item
  const label = room ? t('room.number', { number: item.roomNumber }) : type
  const linkText = <>{t('common.details')}<ArrowRight size={17} strokeWidth={1.5} /></>

  return (
    <article className="room-card">
      <div className="card-image">
        <Photo photo={roomPhoto(type)} alt={t('photos.roomType', { type })}
          sizes={room ? '(max-width: 680px) 94vw, (max-width: 1400px) 48vw, 660px'
            : '(max-width: 680px) 94vw, (max-width: 1024px) 48vw, 420px'} />
      </div>
      <div className="card-body">
        {room && <p className="card-category">{type}</p>}
        <div className="card-heading">
          <h3>{label}</h3>
          <Capacity count={item.capacity} />
        </div>
        {!room && <p className="card-description">{item.description || t('room.noDescription')}</p>}
        {room ? <Amenities value={item.amenities} /> : <Amenities value={item.amenities} highlights />}
        <div className="card-bottom">
          <Price amount={item.pricePerNight} />
          {props.viewType ? (
            <button type="button" className="text-action card-link"
              aria-label={t('common.viewDetail', { name: label })} aria-haspopup="dialog" onClick={() => props.viewType(props.item)}>
              {linkText}
            </button>
          ) : (
            <Link className="text-action card-link" aria-label={t('common.viewDetail', { name: label })} to={props.to}>
              {linkText}
            </Link>
          )}
        </div>
      </div>
    </article>
  )
}
