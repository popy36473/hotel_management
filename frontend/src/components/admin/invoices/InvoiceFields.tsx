import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../../../stores/authStore'
import type { InvoiceGuest } from '../../../hooks/admin/useInvoiceGuests'
import { roomService } from '../../../services/room/roomService'
import { formatVnd } from '../../../utils/format'
import { syncing, type InvoiceRow } from '../../../services/admin/invoiceService'

export function Money({ value }: { value?: bigint | null }) {
  return <span className="bill-money">{value == null ? '—' : formatVnd(value, 'vi')}</span>
}

const date = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })

export function StayDates({ arrival, departure }: { arrival: string; departure: string }) {
  return <span>{date.format(new Date(arrival))} – {date.format(new Date(departure))}</span>
}

export function RoomNumber({ id }: { id: number }) {
  const generation = useAuthStore(s => s.generation)
  const { data } = useQuery({
    queryKey: ['bill-room', generation, id],
    queryFn: ({ signal }) => roomService.inventoryDetail(id, signal),
  })
  return <>{data?.id === id ? data.roomNumber : '#' + id}</>
}

export function Customer({ guest }: { guest: InvoiceGuest }) {
  const { t } = useTranslation()
  return <span className="bill-guest" aria-busy={guest.loading}>
    {guest.name && <strong>{guest.name}</strong>}
    {guest.phone && <small>{t('booking.phone')} · {guest.phone}</small>}
    {guest.email && <small>{guest.email}</small>}
    {guest.loading ? <small>{t('common.loading')}</small>
      : guest.error ? <small className="bill-guest-error">{t(guest.error)}</small>
        : !guest.name && !guest.phone && <small>{t('billing.noContact')}</small>}
    <small>{t('billing.customerId')} #{guest.id}</small>
  </span>
}

export function InvoiceState({ row }: { row: InvoiceRow }) {
  const { t } = useTranslation()
  const state = row.failed ? 'ERROR' : syncing(row) ? 'SYNC' : row.bill?.state
  if (row.bill?.reviewing) return <span className="bill-tag is-ERROR">{t('debt.LOCKED')}</span>
  if (state === 'DEPOSIT_PAID' && row.bill?.pendingPayment) return <span className="bill-tag is-PENDING">{t('debt.PENDING')}</span>
  if (state === 'DEPOSIT_PAID' && row.bill?.balance_due === 0n && !row.bill.overpayment)
    return <span className="bill-tag is-PAID">{t('debt.paid')}</span>
  return <span className={'bill-tag is-' + state}>{t('billing.state.' + state)}</span>
}
