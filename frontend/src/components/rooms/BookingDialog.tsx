import { useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { errorKey } from '../../services/api/client'
import { ResubmitRequired } from '../../services/auth/session'
import { bookingService } from '../../services/booking/bookingService'
import { guestService } from '../../services/guest/guestService'
import { useAuthStore } from '../../stores/authStore'
import type { Room, Stay } from '../../types/room'
import { localDate, nightsBetween, stayError } from '../../utils/dates'
import { formatVnd } from '../../utils/format'
import { Dialog } from '../common/Dialog'
import { Loading, QueryError } from '../common/QueryState'

interface Props {
  room: Room
  stay: Stay
  customer: number
  generation: number
  onClose: () => void
}

type Contact = { fullName: string; phone: string }

export function BookingDialog({ room, stay, customer, generation, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const queries = useQueryClient()
  const profileKey = ['guest', generation, customer]
  const profile = useQuery({
    queryKey: profileKey,
    queryFn: ({ signal }) => guestService.current(customer, signal),
    retry: false, staleTime: Infinity, gcTime: 0,
  })
  const { register, handleSubmit, setError, formState: { isSubmitting, errors } } = useForm<Contact>()
  const key = useRef<string | null>(null)
  const busy = useRef(false)
  const missing = axios.isAxiosError(profile.error) && profile.error.response?.status === 404
  const dates = new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-GB' : 'vi-VN', { dateStyle: 'medium' })
  const estimate = room.pricePerNight * BigInt(nightsBetween(stay.arrival, stay.departure))

  async function submit(values: Contact) {
    if (busy.current || !profile.data) return
    const issue = stayError(stay, false)
    if (issue) return setError('root', { message: issue.message })
    busy.current = true
    const fullName = values.fullName.trim()
    const phone = values.phone.trim()
    let editing = fullName !== profile.data.full_name || phone !== profile.data.phone
    try {
      if (editing) {
        await guestService.update(fullName, phone, generation)
        if (generation !== useAuthStore.getState().generation) return
        queries.setQueryData(profileKey, { id: customer, full_name: fullName, phone })
        editing = false
      }
      // Keep the same key if a response is lost after Booking has already held the room.
      key.current ??= crypto.getRandomValues(new Uint32Array(4)).join('-')
      const item = await bookingService.create(customer, room.id, stay, key.current, generation)
      if (generation !== useAuthStore.getState().generation) return
      void queries.invalidateQueries({ queryKey: ['bookings', generation] })
      void queries.invalidateQueries({ queryKey: ['availability'], refetchType: 'none' })
      void navigate('/bookings/' + item.id)
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined
      const conflict = status === 409 || status === 404
      if (conflict && !editing) void queries.invalidateQueries({ queryKey: ['availability'] })
      const message = error instanceof ResubmitRequired ? 'auth.resubmit'
        : conflict ? (editing ? 'booking.syncing' : 'booking.conflict') : errorKey(error)
      setError('root', { message })
    } finally {
      busy.current = false
    }
  }

  return (
    <Dialog title={t('booking.review')} className="reservation-dialog" onClose={() => { if (!busy.current) onClose() }}>
      <h2 className="section-title">{t('booking.review')}</h2>
      <div className="reservation-stay">
        <strong>{t('room.number', { number: room.roomNumber })} · {room.roomType}</strong>
        <span>{dates.format(localDate(stay.arrival))} – {dates.format(localDate(stay.departure))}</span>
        <span>{t('common.guests', { count: stay.capacity })}</span>
        <div><span>{t('room.estimate')}</span><strong>{formatVnd(estimate, i18n.language)}</strong></div>
      </div>
      {missing ? <div role="alert">
        <p>{t('booking.syncing')}</p>
        <button type="button" className="text-action" onClick={() => void profile.refetch()}>{t('common.retry')}</button>
      </div> : profile.error ? <QueryError compact error={profile.error} retry={profile.refetch} />
        : !profile.data ? <Loading count={1} /> : (
          <form noValidate onSubmit={event => void handleSubmit(submit)(event)} className="reservation-form">
            <p className="small-copy">{t('booking.contact')}</p>
            {(['fullName', 'phone'] as const).map(field => (
              <label key={field}>
                <span>{t('booking.' + field)}</span>
                <input type={field === 'phone' ? 'tel' : 'text'} required readOnly={isSubmitting}
                  autoComplete={field === 'phone' ? 'tel' : 'name'} maxLength={field === 'phone' ? 32 : 120}
                  defaultValue={(field === 'phone' ? profile.data.phone : profile.data.full_name) ?? ''}
                  aria-invalid={!!errors[field]}
                  {...register(field, { validate: value => !!value.trim() || 'auth.required' })} />
                {errors[field] && <span role="alert" className="field-error">{t('auth.required')}</span>}
              </label>
            ))}
            <p className="small-copy">{t('booking.hold')}</p>
            {errors.root?.message && <div role="alert" className="field-error">
              <p>{t(errors.root.message)}</p>
              <Link className="text-action" to="/bookings">{t('booking.mine')}</Link>
            </div>}
            <button type="submit" className="button button-dark w-full"
              disabled={isSubmitting || errors.root?.message === 'booking.conflict'}>
              {t(isSubmitting ? 'auth.processing' : 'booking.reserve')}
            </button>
          </form>
        )}
    </Dialog>
  )
}
