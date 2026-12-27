import { useQuery } from '@tanstack/react-query'
import { Input, Skeleton } from 'antd'
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { RefreshButton, RequestError } from '../../components/admin/AdminFeedback'
import { AdminPagination } from '../../components/admin/AdminPagination'
import { Customer, InvoiceState, Money, RoomNumber, StayDates } from '../../components/admin/invoices/InvoiceFields'
import { usePageTitle } from '../../hooks/usePageTitle'
import { useInvoiceGuests, type InvoiceGuest } from '../../hooks/admin/useInvoiceGuests'
import { invoiceService, invoiceStates, syncing, type InvoiceRow } from '../../services/admin/invoiceService'
import { bookingService, bookingStates } from '../../services/booking/bookingService'
import { useAuthStore } from '../../stores/authStore'
import { readPage } from '../../utils/adminPaging'
import '../../styles/admin-invoices.css'

function Entry({ row, bookingsOnly, guest }: { row: InvoiceRow; bookingsOnly: boolean; guest: InvoiceGuest }) {
  const { t } = useTranslation()
  const { booking: b, bill } = row
  const ready = !syncing(row)
  const target = '/admin/invoices/' + b.id
  return <tr>
    <td>
      <Link className="bill-code" title={b.id} to={target}>{b.id}</Link>
      <small><StayDates {...b} /></small>
    </td>
    <td><Customer guest={guest} /></td>
    <td data-label={t('inventory.roomNumber')}><RoomNumber id={b.room_id} /></td>
    {bookingsOnly ? <>
      <td data-label={t('billing.room')}><Money value={b.total} /></td>
      <td><span className={'bill-tag is-' + b.state}>{t('booking.state.' + b.state)}</span></td>
    </> : <>
      <td className="numeric" data-label={t('billing.room')}>
        <Money value={ready ? bill?.room_total : null} />
        <small><span className="bill-mobile-label">{t('billing.extras')} </span><Money value={ready ? bill?.extras : null} /></small>
      </td>
      <td className="numeric" data-label={t('billing.total')}>
        <Money value={ready ? bill?.total : null} />
        <small><span className="bill-mobile-label">{t('billing.paid')} </span><Money value={bill?.deposit_status === 'REVIEW' ? null : bill?.netPaid ?? bill?.deposit_paid} /></small>
      </td>
      <td className="numeric" data-label={t('billing.due')}><strong><Money value={ready ? bill?.balance_due : null} /></strong></td>
      <td><InvoiceState row={row} /></td>
    </>}
    <td><Link className="bill-open" to={target}>{!bookingsOnly && b.state === 'CHECKED_IN' && bill?.balance_due ? 'Thanh toán' : t(bookingsOnly ? 'billing.view' : 'billing.details')}<ChevronRight size={15} /></Link></td>
  </tr>
}

export default function InvoicesPage({ bookingsOnly = false }: { bookingsOnly?: boolean }) {
  const { t } = useTranslation()
  const generation = useAuthStore(s => s.generation)
  const [params, setParams] = useSearchParams()
  const { page, size } = readPage(params)
  const term = params.get('q') ?? ''
  const states: readonly string[] = bookingsOnly ? bookingStates : invoiceStates
  const status = states.find(v => params.get('status') === v) ?? ''
  const title = t(bookingsOnly ? 'billing.bookings' : 'billing.title')
  usePageTitle(title)

  const bookings = useQuery({
    queryKey: ['admin-stays', generation],
    queryFn: ({ signal }) => bookingService.list(signal),
    staleTime: 0, refetchOnWindowFocus: true,
    refetchInterval: q => q.state.dataUpdateCount < 5 && q.state.data?.some(b => b.state === 'PENDING') ? 5000 : false,
  })
  const search = term.trim().toLowerCase()
  const matches = (bookings.data ?? []).filter(b =>
    (b.id.includes(search) || String(b.customer).includes(search)) && (!bookingsOnly || !status || status === b.state)
  ).sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
  const byInvoice = !bookingsOnly && !!status
  const lastPage = (count: number) => Math.max(0, Math.ceil(count / size) - 1)
  const offset = Math.min(page, lastPage(matches.length)) * size
  const candidates = byInvoice ? matches : matches.slice(offset, offset + size)
  const bills = useQuery({
    queryKey: ['admin-bills', generation, candidates.map(b => [b.id, b.state, b.rev, b.total.toString()])],
    queryFn: ({ signal }) => invoiceService.rows(candidates, signal),
    enabled: !bookingsOnly && candidates.length > 0,
    staleTime: 0, gcTime: 0, refetchOnWindowFocus: true,
    refetchInterval: q => !byInvoice && q.state.dataUpdateCount < 5 && q.state.data?.some(syncing) ? 4000 : false,
  })
  const allRows: InvoiceRow[] = bookingsOnly ? candidates.map(booking => ({ booking })) : bills.data ?? []
  const filtered = byInvoice ? allRows.filter(r => !syncing(r) && r.bill?.state === status) : allRows
  const total = byInvoice ? filtered.length : matches.length
  const current = Math.min(page, lastPage(total))
  const rows = byInvoice ? filtered.slice(current * size, (current + 1) * size) : filtered
  const guests = useInvoiceGuests(rows)
  const busy = bookings.isFetching || bills.isFetching || guests.busy
  const error = bookings.error ?? bills.error
  const loading = !bookings.data || (!bookingsOnly && candidates.length > 0 && !bills.data)
  function refresh() {
    guests.refresh()
    void bookings.refetch()
    if (!bookingsOnly && candidates.length) void bills.refetch()
  }

  function update(values: { q?: string; status?: string; page?: number; size?: number }) {
    const next = new URLSearchParams(params)
    next.delete('page')
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, String(value))
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  return <>
    <div className="admin-heading bill-heading">
      <div><h1>{title}</h1><p>{t(bookingsOnly ? 'billing.bookingHint' : 'billing.invoiceHint')}</p></div>
      <RefreshButton busy={busy} refresh={refresh} />
    </div>
    <section className="admin-box bill-list" aria-label={title} aria-busy={busy}>
      <div className="bill-filter">
        <Input prefix={<Search size={16} />} value={term} placeholder={t('billing.search')} aria-label={t('billing.search')}
          maxLength={60} allowClear onChange={e => update({ q: e.target.value })} />
        <label className="role-filter"><select aria-label={t('inventory.status')} value={status}
          onChange={e => update({ status: e.target.value })}>
          <option value="">{t('billing.all')}</option>
          {states.map(key => <option key={key} value={key}>{t((bookingsOnly ? 'booking.state.' : 'billing.state.') + key)}</option>)}
        </select><ChevronDown size={16} /></label>
        {(term || status) && <button onClick={() => update({ q: '', status: '' })}><X size={15} />{t('admin.clear')}</button>}
      </div>
      {error ? <RequestError error={error} busy={busy} retry={refresh} />
        : loading ? <Skeleton active paragraph={{ rows: 5 }} /> : <>
          {byInvoice && allRows.some(r => r.failed || syncing(r)) && <p role="status" className="bill-note">{t('billing.incomplete')}</p>}
          {!rows.length ? <p role="status" className="admin-empty">{t(term || status ? 'billing.noMatches' : 'billing.empty')}</p>
            : <div className="bill-scroll">
              <table className="bill-table">
                <thead><tr>
                  <th>{t(bookingsOnly ? 'billing.bookingId' : 'billing.invoiceId')}<small>{t('billing.stay')}</small></th>
                  <th>{t('billing.customer')}</th><th>{t('inventory.roomNumber')}</th>
                  <th className={bookingsOnly ? '' : 'numeric'}>{t('billing.room')}{!bookingsOnly && <small>{t('billing.extras')}</small>}</th>
                  {!bookingsOnly && <>
                    <th className="numeric">{t('billing.total')}<small>{t('billing.paid')}</small></th>
                    <th className="numeric">{t('billing.due')}</th>
                  </>}
                  <th>{t('inventory.status')}</th><th><span className="sr-only">{t('billing.view')}</span></th>
                </tr></thead>
                <tbody>{rows.map(row => <Entry key={row.booking.id} row={row} bookingsOnly={bookingsOnly}
                  guest={guests.customer(row.booking.customer)} />)}</tbody>
              </table>
            </div>}
          <AdminPagination data={{ content: rows, size, page: current, totalElements: total,
            totalPages: Math.ceil(total / size), last: current === lastPage(total) }} update={update} range="billing.range" />
        </>}
    </section>
  </>
}
