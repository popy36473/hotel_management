import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, Layers } from 'lucide-react'
import { Gallery } from '../../components/common/Gallery'
import { EmptyState, Loading, QueryError } from '../../components/common/QueryState'
import { Amenities, Capacity } from '../../components/rooms/RoomInfo'
import { StayEstimate } from '../../components/rooms/StayEstimate'
import { useRoom } from '../../hooks/useRooms'
import { usePageTitle } from '../../hooks/usePageTitle'
import { roomPhoto } from '../../utils/photos'
import { readSearch, roomsUrl } from '../../utils/roomSearch'

export default function RoomDetailPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const [params] = useSearchParams()
  const search = readSearch(params)
  const roomId = id && /^[1-9]\d*$/u.test(id) ? Number(id) : NaN
  const { data: room, isFetching, error, refetch } = useRoom(roomId)
  const name = room ? t('room.number', { number: room.roomNumber }) : t('common.details')
  usePageTitle(name)

  return (
    <div className="container-page room-detail">
      <Link className="text-action back-link" to={roomsUrl(search)}>
        <ChevronLeft size={17} strokeWidth={1.6} />{t('rooms.back')}
      </Link>
      {!Number.isSafeInteger(roomId) ? <EmptyState message={t('errors.notFound')} />
        : isFetching && !room ? <Loading count={1} /> : error ? (
          <QueryError error={error} retry={refetch} />
        ) : room && (
          <>
            <div className="room-title">
              <h1 className="section-title">{name}</h1>
              <span>{room.roomType}</span>
            </div>
            <Gallery room items={[
              { photo: roomPhoto(room.roomType), alt: t('photos.roomType', { type: room.roomType }) },
              { photo: 'pool', alt: t('photos.pool') },
              { photo: 'lobby', alt: t('photos.lobby') },
            ]} />
            <p className="photo-note">{t('room.photoNote')}</p>
            <div className="detail-columns">
              <div className="detail-overview">
                <div className="room-meta">
                  <Capacity count={room.capacity} />
                  <span><Layers size={17} strokeWidth={1.5} />{t('room.floor', { number: room.floor })}</span>
                </div>
                <h2>{t('room.intro')}</h2>
                <p className="body-copy">{room.description || t('room.noDescription')}</p>
                <h2>{t('room.amenities')}</h2>
                <Amenities value={room.amenities} />
              </div>
              <StayEstimate key={`${room.id}-${params.toString()}`} room={room} initial={search} />
            </div>
          </>
        )}
    </div>
  )
}
