import { CancelBooking } from '../../components/common/CancelBooking'
import { Settlement } from '../../components/admin/invoices/Settlement'
import { DebtCheckout } from '../../components/admin/invoices/DebtCheckout'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Skeleton } from 'antd'
import { ArrowLeft, CheckCircle2, LogIn, LogOut, Plus, Printer, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { RefreshButton, RequestError } from '../../components/admin/AdminFeedback'
import { Customer, InvoiceState, Money, RoomNumber, StayDates } from '../../components/admin/invoices/InvoiceFields'
import { ChargeEditor } from '../../components/admin/invoices/ChargeControls'
import { InvoiceActionModal } from '../../components/admin/invoices/InvoiceActionModal'
import { hotel } from '../../constants/hotel'
import { usePageTitle } from '../../hooks/usePageTitle'
import { useInvoiceQuantity } from '../../hooks/admin/useInvoiceQuantity'
import { useInvoiceGuests, type InvoiceGuest } from '../../hooks/admin/useInvoiceGuests'
import { canCharge, invoiceService, syncing, type InvoiceAction, type InvoiceRow } from '../../services/admin/invoiceService'
import { settlement } from '../../services/admin/settlement'
import { bookingId } from '../../services/booking/bookingService'
import { useAuthStore } from '../../stores/authStore'
import { nightsBetween } from '../../utils/dates'
import { hotelDay } from '../../utils/analyticsDates'
import '../../styles/admin-invoices.css'

function Sheet({ row, guest, quantity, clearSuccess }: {
  row: InvoiceRow; guest: InvoiceGuest; quantity: ReturnType<typeof useInvoiceQuantity>; clearSuccess: () => void
}) {
  const { t } = useTranslation()
  const { booking: b, bill } = row
  if (!bill) return null
  const review = bill.reviewing || bill.state === 'REFUND_PENDING' || bill.deposit_status === 'REVIEW'
  return <article className="admin-box bill-paper">
    <header>
      <strong>{hotel.name}</strong>
      <div><h1>{t('billing.receipt')}</h1><InvoiceState row={row} /></div>
    </header>
    <div className="bill-reference">{t('billing.invoiceId')} <strong>{bill.booking_id}</strong></div>
    <dl className="bill-stay">
      <div><dt>{t('billing.customer')}</dt><dd><Customer guest={guest} /></dd></div>
      <div><dt>{t('inventory.roomNumber')}</dt><dd><RoomNumber id={b.room_id} /><small>{t('booking.state.' + b.state)}</small></dd></div>
      <div><dt>{t('billing.stay')}</dt><dd><StayDates {...b} /><small>{t('billing.nights', { n: nightsBetween(b.arrival, b.departure) })}</small></dd></div>
    </dl>
    <table className="bill-items" aria-busy={quantity.busy}>
      <thead><tr><th>{t('billing.description')}</th><th>{t('billing.service.quantity')}</th><th>{t('billing.amount')}</th></tr></thead>
      <tbody>
        <tr><td>{t('billing.room')}
          <small>{t('admin.perNight')} <Money value={b.rate} /></small></td>
          <td>{t('billing.nights', { n: nightsBetween(b.arrival, b.departure) })}</td>
          <td><Money value={bill.room_total} /></td></tr>
        {bill.items.map(item => <tr key={item.id}>
          <td>{item.label}{item.unit_price != null && <small><Money value={item.unit_price} /></small>}</td>
          <td>
            {canCharge(row) ? <ChargeEditor key={item.quantity} item={item} due={bill.balance_due}
              busy={quantity.busy} change={value => { clearSuccess(); quantity.change(item, value) }} />
              : item.quantity ?? 1}
          </td>
          <td><Money value={item.amount} /></td>
        </tr>)}
        {!bill.items.length && <tr><td colSpan={3}>{t('billing.noItems')}</td></tr>}
      </tbody>
    </table>
    {quantity.error && <p role="alert" className="charge-error">{t(quantity.error)}</p>}
    <div className="bill-bottom">
      <div className="bill-memo">
        <h2>{t('billing.payment')}</h2>
        {bill.pendingPayment && !review && <p role="status">{t('booking.payment.PENDING')}</p>}
        <p>{bill.deposit_status ? t('billing.deposit.' + bill.deposit_status) : t('billing.noDeposit')}</p>
        {(review || !!bill.overpayment) && <p>{t('billing.review')}</p>}
        {bill.state === 'BALANCE_DUE' && <p>{t('billing.noCollection')}</p>}
        {bill.balance_due == null && <p>{t('billing.noBalance')}</p>}
      </div>
      <dl className="bill-totals">
        <div><dt>{t('billing.room')}</dt><dd><Money value={bill.room_total} /></dd></div>
        <div><dt>{t('billing.extras')}</dt><dd><Money value={bill.extras} /></dd></div>
        <div><dt>{t('billing.total')}</dt><dd><Money value={bill.total} /></dd></div>
        <div><dt>{t('billing.paid')}</dt><dd><Money value={bill.deposit_status === 'REVIEW' ? null : bill.netPaid ?? bill.deposit_paid} /></dd></div>
        {!!bill.refunded && <div><dt>{t('debt.refund')}</dt><dd><Money value={bill.refunded} /></dd></div>}
        {!!bill.overpayment && <div className="bill-excess"><dt>{t('billing.excess')}</dt><dd><Money value={bill.overpayment} /></dd></div>}
        <div><dt>{t('billing.due')}</dt><dd><Money value={bill.balance_due} /></dd></div>
      </dl>
    </div>
  </article>
}

function Detail({ id }: { id: string }) {
  const { t } = useTranslation()
  const location = useLocation()
  const generation = useAuthStore(s => s.generation)
  const admin = useAuthStore(s => s.user?.role === 'ADMIN')
  const quantity = useInvoiceQuantity(id)
  const [modal, setModal] = useState<InvoiceAction['kind'] | null>(null)
  const [success, setSuccess] = useState('')
  const query = useQuery({
    queryKey: ['admin-invoice', generation, id],
    queryFn: async ({ signal, client, queryKey }) => {
      const row = await invoiceService.detail(id, signal)
      // A cancelled link may have no payment webhook. Ask Billing once on entry,
      // then poll only the invoice while waiting for a confirmed receipt.
      if (row.bill?.pendingPayment && (admin || row.booking.state === 'CHECKED_IN') && !row.bill.reviewing && !client.getQueryData(queryKey)) {
        const status = await settlement(id, generation).read(true, signal).catch(() => null)
        signal.throwIfAborted()
        if (status && !status.pending) return invoiceService.detail(id, signal)
      }
      return row
    },
    staleTime: 0, gcTime: 0, refetchOnWindowFocus: true,
    refetchInterval: q => {
      const row = q.state.data
      if (!row || q.state.error) return false
      if (row.booking.state === 'CHECKED_IN' && row.bill?.frozen) return 10000
      if (syncing(row)) return q.state.dataUpdateCount < 8 ? 3500 : false
      if (row.bill?.pendingPayment && !row.bill.reviewing) {
        // Stop background checks after the 15-minute payment window.
        return q.state.dataUpdateCount < 150 ? 6000 : false
      }
      return row.booking.state === 'PENDING' ? 8000 : false
    },
  })
  const { data, isFetching, refetch, error } = query
  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted) void refetch()
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [refetch])
  const waiting = data && syncing(data)
  const ready = !!data?.bill && !error && !waiting
  const guests = useInvoiceGuests(ready && data ? [data] : [])
  const checkIn = data?.booking.state === 'CONFIRMED'
  const checkOut = data?.booking.state === 'CHECKED_IN'
  const recovering = checkOut && !!data?.bill?.frozen
  const today = data?.booking.arrival === hotelDay()
  const open = (kind: InvoiceAction['kind']) => { quantity.reset(); setSuccess(''); setModal(kind) }
  return <section className="bill-detail">
    <div className="bill-tools">
      <Link to="/admin/invoices"><ArrowLeft size={16} />{t('billing.title')}</Link>
      <RefreshButton busy={isFetching || guests.busy || quantity.busy} refresh={() => { quantity.reset(); void refetch(); guests.refresh() }} />
      {data && <CancelBooking key={data.booking.state} item={data.booking} staff />}
      {admin && data?.bill && (data.bill.reviewing || data.bill.pendingPayment || !!data.bill.overpayment
        || ['BALANCE_DUE','REFUND_PENDING','REFUNDED','AWAITING_DEPOSIT'].includes(data.bill.state)) &&
        <Link className="admin-btn" to={'/admin/reconciliation?booking=' + id}>{t('admin.reconciliation')}</Link>}
      {ready && <button type="button" className="admin-btn" disabled={guests.busy || quantity.busy} onClick={() => window.print()}>
        <Printer size={16} />{t('billing.print')}
      </button>}
    </div>
    {success && <div className="admin-success" role="status"><CheckCircle2 size={17} />{t(success)}
      <button aria-label={t('common.close')} onClick={() => setSuccess('')}><X size={16} /></button>
    </div>}
    {error ? <RequestError error={error} busy={isFetching} retry={refetch} />
      : !data ? <Skeleton active paragraph={{ rows: 7 }} />
        : waiting ? <div className="admin-box bill-sync" role="status">
          <h1>{t('billing.state.SYNC')}</h1>
          <p>{t('booking.state.' + data.booking.state)} · {data.booking.id}</p>
          {data.bill && <p>{t('billing.state.' + data.bill.state)}
            {data.bill.deposit_status && ' · ' + t('billing.deposit.' + data.bill.deposit_status)}</p>}
          <p>{t('billing.sync')}</p>
        </div> : <>
          <Sheet row={data} guest={guests.customer(data.booking.customer)}
            quantity={quantity} clearSuccess={() => setSuccess('')} />
          <fieldset className="bill-tools" disabled={quantity.busy}>
            {canCharge(data) && <button type="button" className="admin-btn" onClick={() => open('charge')}>
              <Plus size={16} />{t('billing.actions.charge')}</button>}
            {checkIn && !today && <span className="bill-date-note">{t('billing.arrivalOnly')}</span>}
            {checkIn && today && <button type="button" className="admin-btn primary" onClick={() => open('check-in')}>
              <LogIn size={16} />{t('billing.actions.check-in')}</button>}
            {admin && checkOut && !recovering && data.bill?.state === 'DEPOSIT_PAID' &&
              data.bill.deposit_status === 'PAID' && !!data.bill.balance_due &&
              <DebtCheckout key={String(data.bill.balance_due) + String(data.bill.pendingPayment) + String(data.bill.reviewing)}
                id={id} due={data.bill.balance_due} blocked={!!data.bill.pendingPayment || !!data.bill.reviewing} />}
            {data.bill && (admin || data.bill.state !== 'BALANCE_DUE') &&
              <Settlement bill={data.bill} openDebt={admin && location.state?.collect === true}
                active={(checkOut && !recovering) ||
                (admin && data.booking.state === 'CHECKED_OUT' && data.bill.state === 'BALANCE_DUE')} />}
            {recovering && <p role="status">{t('billing.checkoutPending')}</p>}
            {checkOut && !recovering && <button disabled={data.bill?.balance_due !== 0n || !!data.bill.reviewing || !!data.bill.pendingPayment || !!data.bill.overpayment || data.bill.deposit_status !== 'PAID'} type="button" className="admin-btn primary" onClick={() => open('check-out')}>
              <LogOut size={16} />{t('billing.actions.check-out')}</button>}
          </fieldset>
        </>}
    {modal && data && (modal !== 'check-out' || (checkOut && !recovering)) &&
      <InvoiceActionModal key={modal} kind={modal} row={data} close={() => setModal(null)}
      saved={() => { setModal(null); setSuccess('billing.saved.' + modal) }} />}
  </section>
}

export default function InvoicePage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const { pathname, search, hash } = useLocation()
  usePageTitle(t('billing.receipt'))
  // Only Billing can confirm a payment, including after a payOS return or cancellation.
  if (search || hash) return <Navigate to={pathname} replace />
  return id && bookingId.safeParse(id).success ? <Detail key={id} id={id} /> : <p role="alert">{t('errors.notFound')}</p>
}
