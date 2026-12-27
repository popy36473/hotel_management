import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarCheck, CalendarX2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useRoomAvailability } from '../../hooks/useRooms'
import { useAuthStore } from '../../stores/authStore'
import { searchParams } from '../../utils/roomSearch'
import { BookingDialog } from './BookingDialog'
import type { Room, Stay } from '../../types/room'
import { nightsBetween, stayError } from '../../utils/dates'
import { formatVnd } from '../../utils/format'
import { StayFields } from '../forms/StayFields'
import { QueryError } from '../common/QueryState'
import { Price } from './RoomInfo'

function Availability({ room, stay }: { room: Room; stay: Stay }) {
  const { t } = useTranslation()
  const result = useRoomAvailability(stay, room.id, room.roomType)
  const user = useAuthStore(s => s.user)
  const generation = useAuthStore(s => s.generation)
  const [review, setReview] = useState(false)
  const from = '/rooms/' + room.id + '?' + searchParams(stay)
  const available = result.isSuccess && !result.isFetching && result.data
  const Icon = result.data ? CalendarCheck : CalendarX2
  return (
    <>
      {result.isFetching ? <p role="status" className="availability">{t('room.checking')}</p>
        : result.error ? <QueryError error={result.error} retry={result.refetch} loginReturnTo={from} availability compact />
        : <p role="status" className="availability">
          <Icon size={18} aria-hidden="true" />{t(result.data ? 'room.available' : 'room.unavailable')}
        </p>}
      <button type="button" className="button button-dark w-full" aria-haspopup="dialog"
        disabled={!available || user?.role !== 'CUSTOMER'} onClick={() => setReview(true)}>
        {t('nav.book')}
      </button>
      {available && !user && <Link className="text-action" to="/login" state={{ from }}>{t('nav.login')}</Link>}
      {user && user.role !== 'CUSTOMER' && <p className="small-copy unavailable-note">{t('booking.customerOnly')}</p>}
      {review && user?.role === 'CUSTOMER' && <BookingDialog key={generation} customer={user.id}
        generation={generation} room={room} stay={stay} onClose={() => setReview(false)} />}
    </>
  )
}

export function StayEstimate({ room, initial }: { room: Room; initial: Stay }) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [stay, setStay] = useState<Stay>({ arrival: initial.arrival, departure: initial.departure, capacity: initial.capacity })
  const hasDates = Boolean(stay.arrival || stay.departure)
  const issue = stay.capacity > room.capacity
    ? { field: 'capacity' as const, message: 'validation.maxGuests' }
    : stayError(stay, true)
  const nights = hasDates && !issue ? nightsBetween(stay.arrival, stay.departure) : 0

  return (
    <aside className="estimate" aria-label={t('room.estimate')}>
      <Price amount={room.pricePerNight} />
      <div className="estimate-fields">
        <StayFields stay={stay} onChange={setStay} maxCapacity={room.capacity} invalid={issue?.field} errorId={id} />
      </div>
      {issue && <p id={id} className="field-error" role="alert">{t(issue.message, { count: room.capacity })}</p>}
      <div className="estimate-totals" aria-live="polite">
        <div>
          <span>{t('room.nights')}</span>
          <span>{nights || '—'}</span>
        </div>
        <div>
          <span>{t('room.estimate')}</span>
          <strong>{nights ? formatVnd(room.pricePerNight * BigInt(nights), i18n.language) : '—'}</strong>
        </div>
      </div>
      <p className="small-copy">{t(nights ? 'room.disclaimer' : 'room.chooseStay')}</p>
      {nights > 0 ? <Availability room={room} stay={stay} /> :
        <button type="button" className="button button-dark w-full" disabled>{t('nav.book')}</button>}
    </aside>
  )
}
