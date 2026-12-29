import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Landmark, Moon, ReceiptText, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { EmptyState, Loading, QueryError } from '../../components/common/QueryState'
import { Photo } from '../../components/common/Photo'
import { usePageTitle } from '../../hooks/usePageTitle'
import { bookingId, bookingService, bookingStates, type Booking } from '../../services/booking/bookingService'
import { readInvoice, syncing } from '../../services/booking/invoice'
import { useAuthStore } from '../../stores/authStore'
import { nightsBetween } from '../../utils/dates'
import { formatVnd } from '../../utils/format'
import { roomPhoto } from '../../utils/photos'
import { CancelBooking } from '../../components/common/CancelBooking'
import { DepositPanel } from './DepositPanel'
import { RefundList } from './RefundPanel'
import { StayInvoice } from './StayInvoice'
import '../../styles/bookings.css'

type StayProps = { item: Booking; history?: boolean; detail?: boolean; refresh: () => void }

function StayCard({ item, history, detail, refresh }: StayProps) {
  const { t, i18n } = useTranslation()
  const dates = new Intl.DateTimeFormat(i18n.language === 'vi' ? 'vi-VN' : 'en-GB',
    { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
  const room = item.room_number ? t('booking.roomNumber', { number: item.room_number })
    : t('booking.room', { id: item.room_id })
  const type = item.room_type?.trim()
  const code = item.id.slice(0, 8).toUpperCase()
  const pending = item.state === 'PENDING'
  const generation = useAuthStore(s => s.generation)
  const query = useQuery({
    queryKey: ['my-invoice', generation, item.customer, item.id, item.rev, item.state, item.total.toString()],
    queryFn: ({ signal }) => readInvoice(item, signal),
    enabled: !pending,
    staleTime: 0, gcTime: 0, refetchOnWindowFocus: true, retry: false,
    refetchInterval: q => {
      if (!q.state.data || q.state.error) return false
      if (syncing(q.state.data)) return q.state.dataUpdateCount < 5 ? 4000 : false
      return q.state.data.bill?.pendingPayment ? 12000 : q.state.data.bill?.state === 'REFUND_PENDING' ? 30000 : false
    },
  })
  const bill = query.isSuccess && !syncing(query.data) && query.data.bill?.state !== 'VOID' ? query.data.bill : undefined
  const title = history ? t('booking.invoiceCode', { code }) : room
  return <article className={'stay-card' + (detail ? ' booking-detail' : '') + (history ? ' stay-history' : '')}>
    <div className="booking-summary">
      {history ? <span className="stay-receipt-icon"><ReceiptText size={22} /></span>
        : <Photo className="stay-photo" photo={roomPhoto(type ?? '')} alt="" sizes="150px" />}
      <div className="stay-info">
        <div className="stay-title">
          <h2>{detail ? title : <Link to={'/bookings/' + item.id}>
            {title}<ChevronRight size={16} aria-hidden="true" />
          </Link>}</h2>
          {!history && <span className={'stay-state is-' + item.state}>{t('booking.state.' + item.state)}</span>}
        </div>
        <div className="stay-meta">
          {history && <strong>{room}</strong>}
          {type && <span className="stay-type">{type.toLocaleLowerCase()}</span>}
          {!history && <span title={item.id}>{t('billing.bookingId')} · {detail ? item.id : '#' + code}</span>}
        </div>
        <div className="stay-dates">
          <span><CalendarDays size={15} aria-hidden="true" />
            <time dateTime={item.arrival}>{dates.format(new Date(item.arrival))}</time>
            <ArrowRight size={14} aria-label={t('booking.until')} />
            <time dateTime={item.departure}>{dates.format(new Date(item.departure))}</time>
          </span>
          <span><Moon size={14} aria-hidden="true" />{t('billing.nights', { n: nightsBetween(item.arrival, item.departure) })}</span>
        </div>
      </div>
      {!history && <div className="stay-price">
        <span>{t(bill ? 'booking.billTotal' : 'booking.total')}</span>
        <strong>{formatVnd(bill?.total ?? item.total, i18n.language)}</strong>
      </div>}
    </div>
    {pending ? <DepositPanel booking={item} refresh={refresh} />
      : <StayInvoice query={query} history={history} detail={detail} />}
    {!history && <CancelBooking key={item.state} item={item} />}
  </article>
}

function BookingTabs({ history, refunds }: { history: boolean; refunds?: boolean }) {
  const { t } = useTranslation()
  return <nav aria-label={t('booking.mine')}>
    <Link to="/bookings" aria-current={!history && !refunds ? 'page' : undefined}><CalendarDays size={17} />{t('booking.orders')}</Link>
    <Link to="/bookings/invoices" aria-current={history ? 'page' : undefined}><ReceiptText size={17} />{t('booking.invoices')}</Link>
    <Link to="/bookings/refunds" aria-current={refunds ? 'page' : undefined}><Landmark size={17} />{t('refund.tab')}</Link>
  </nav>
}

function BookingList({ history, owner }: { history: boolean; owner: number }) {
  const { t } = useTranslation()
  const generation = useAuthStore(s => s.generation)
  const [filter, setFilter] = useState('')
  const [visible, setVisible] = useState(6)
  const list = useQuery({
    queryKey: ['bookings', generation, owner],
    queryFn: ({ signal }) => bookingService.list(signal, owner),
    staleTime: 0, gcTime: 0, refetchOnWindowFocus: true,
    refetchInterval: query => query.state.data?.some(b => b.state === 'PENDING') ? 4000 : false,
  })
  if (list.error) return <QueryError error={list.error} retry={list.refetch} />
  if (!list.data) return <Loading count={1} />
  const matches = list.data.filter(b => (!history || b.state !== 'PENDING') && (!filter || b.state === filter))
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
  return <>
    <div className="stay-controls">
      <BookingTabs history={history} />
      <label className="stay-filter">
        <select aria-label={t('inventory.status')} value={filter} onChange={e => { setFilter(e.target.value); setVisible(6) }}>
          <option value="">{t('billing.all')}</option>
          {bookingStates.filter(state => !history || state !== 'PENDING').map(state =>
            <option key={state} value={state}>{t('booking.state.' + state)}</option>)}
        </select><ChevronDown size={15} />
      </label>
    </div>
    {!matches.length ? <EmptyState message={t(filter ? 'booking.noMatches' : history ? 'booking.noInvoices' : 'booking.empty')}>
      {filter && <button className="text-action" onClick={() => setFilter('')}>{t('admin.clear')}</button>}
    </EmptyState> : <ul className="booking-list">
      {matches.slice(0, visible).map(item => <li key={item.id}>
        <StayCard item={item} history={history} refresh={list.refetch} />
      </li>)}
    </ul>}
    {visible < matches.length && <button className="text-action stay-more" onClick={() => setVisible(n => n + 6)}>
      {t('booking.more')}<ChevronDown size={16} />
    </button>}
  </>
}

function BookingDetail({ id, owner }: { id: string; owner: number }) {
  const generation = useAuthStore(s => s.generation)
  const detail = useQuery({
    queryKey: ['booking', generation, id, owner],
    queryFn: ({ signal }) => bookingService.detail(id, signal, owner),
    staleTime: 0, gcTime: 0, refetchOnWindowFocus: true,
    refetchInterval: query => query.state.data?.state === 'PENDING' ? 4000 : false,
  })
  if (detail.error) return <QueryError error={detail.error} retry={detail.refetch} />
  if (!detail.data) return <Loading count={1} />
  return <StayCard item={detail.data} detail refresh={detail.refetch} />
}

export default function BookingPage({ history = false, refunds = false }: { history?: boolean; refunds?: boolean }) {
  const { t } = useTranslation()
  const { id } = useParams()
  const { pathname, search, hash } = useLocation()
  const user = useAuthStore(s => s.user)
  const generation = useAuthStore(s => s.generation)
  const cache = useQueryClient()
  const title = t(refunds ? 'refund.page' : id ? 'booking.detail' : history ? 'booking.invoices' : 'booking.mine')
  usePageTitle(title)
  if (!user || user.role !== 'CUSTOMER') return null
  // Discard payOS redirect parameters. Only authenticated API responses drive the UI.
  if (search || hash) return <Navigate to={pathname} replace />
  function refresh() {
    for (const key of [id ? 'booking' : 'bookings', 'deposit', 'my-invoice', 'refunds']) {
      void cache.invalidateQueries({ queryKey: [key, generation] })
    }
  }
  return (
    <section className="container-page bookings-page">
      <div className="stay-trail">
        <Link to={id ? '/bookings' : '/account'} className="text-action">
          <ChevronLeft size={16} />{t(id ? 'booking.mine' : 'auth.account')}
        </Link>
        <button className="text-action" onClick={refresh}><RefreshCw size={14} />{t('admin.refresh')}</button>
      </div>
      <h1 className="section-title">{title}</h1>
      {refunds ? <>
        <div className="stay-controls"><BookingTabs history={false} refunds /></div>
        <RefundList />
      </> : !id ? <BookingList key={pathname} history={history} owner={user.id} /> : bookingId.safeParse(id).success
        ? <BookingDetail key={id} id={id} owner={user.id} /> : <EmptyState message={t('errors.notFound')} />}
    </section>
  )
}
