import { RefundPanel } from './RefundPanel'
import { useId, useState } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { CheckCircle2, ChevronDown, Printer, ReceiptText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { hotel } from '../../constants/hotel'
import { syncing, type Invoice, type InvoiceRow } from '../../services/booking/invoice'
import { formatVnd } from '../../utils/format'

function paymentState(bill: Invoice) {
  if (bill.reviewing) return 'review'
  if (bill.state === 'REFUNDED') return 'refunded'
  if (bill.state === 'REFUND_PENDING' || bill.overpayment) return 'refundPending'
  if (bill.deposit_status === 'REVIEW') return 'review'
  if (bill.state === 'VOID') return 'void'
  if (bill.pendingPayment) return 'pending'
  if (bill.state === 'SETTLED' || bill.balance_due === 0n) return 'paid'
  if (bill.balance_due == null) return 'unknown'
  return 'due'
}

function Receipt({ bill, detail }: { bill: Invoice; detail?: boolean }) {
  const { t, i18n } = useTranslation()
  const money = (amount?: bigint | null) => amount == null ? '—' : formatVnd(amount, i18n.language)
  const state = paymentState(bill)
  const allocated = bill.deposit_status === 'PAID'
  return <section className="stay-breakdown" aria-label={t('billing.receipt')}>
    <div className="stay-receipt-title">
      <div>
        <h3>{t('billing.receipt')} · {hotel.name}</h3>
        <small>{bill.booking_id}</small>
      </div>
      {detail && <button className="text-action" onClick={() => window.print()}>
        <Printer size={15} />{t('billing.print')}
      </button>}
    </div>
    <dl>
      <div><dt>{t('billing.room')}</dt><dd>{money(bill.room_total)}</dd></div>
      {bill.items.map(item => <div key={item.id}>
        <dt>{item.label}{item.quantity && item.quantity > 1 && <small> · {item.quantity} × {money(item.unit_price)}</small>}</dt>
        <dd>{money(item.amount)}</dd>
      </div>)}
      {!bill.items.length && <div><dt>{t('billing.extras')}</dt><dd>{money(bill.extras)}</dd></div>}
      <div className="receipt-total"><dt>{t('booking.billTotal')}</dt><dd>{money(bill.total)}</dd></div>
      {allocated && <div><dt>{t('booking.deposit')} · payOS</dt><dd>{money(bill.deposit_paid)}</dd></div>}
      {!!bill.refunded && <div><dt>{t('booking.refunded')}</dt><dd>{money(bill.refunded)}</dd></div>}
      {state !== 'void' && state !== 'refunded' && state !== 'refundPending' && <div><dt>{t('booking.paidTotal')}</dt><dd>{money(allocated ? bill.netPaid : null)}</dd></div>}
      {(state === 'paid' || state === 'due' || state === 'pending') &&
        <div className="receipt-due"><dt>{t('booking.remaining')}</dt><dd>{money(bill.balance_due)}</dd></div>}
    </dl>
    {['void', 'review', 'unknown', 'pending'].includes(state) &&
      <p className="stay-note">{t(state === 'void' ? 'booking.closed' : 'booking.billStatus.' + state)}</p>}
  </section>
}

interface Props { query: UseQueryResult<InvoiceRow>; detail?: boolean; history?: boolean }

export function StayInvoice({ query, detail, history }: Props) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(!!detail)
  const regionId = useId()
  if (query.isPending) return <p className="stay-note" role="status">{t('common.loading')}</p>
  if (query.isError || !query.data.bill || syncing(query.data)) {
    const message = query.isError ? 'booking.invoiceError' : query.isFetching
      ? 'booking.invoiceSync' : 'booking.invoiceMissing'
    return <div className="stay-finance">
      <p role="status">{t(message)}</p>
      <button className="text-action" disabled={query.isFetching} onClick={() => void query.refetch()}>{t('common.retry')}</button>
    </div>
  }
  const bill = query.data.bill
  const state = paymentState(bill)
  const money = (amount: bigint) => formatVnd(amount, i18n.language)
  return <>
    <div className="stay-finance">
      <div className="stay-numbers">
        {history && state !== 'void' && <span>{t('booking.billTotal')} <b>{money(bill.total)}</b></span>}
        {!history && state === 'due' && bill.netPaid != null &&
          <span>{t('billing.paid')} <b>{money(bill.netPaid)}</b></span>}
        <span className={'payment-summary is-' + state}>
          {state === 'paid' && <CheckCircle2 size={16} />}
          {t('booking.billStatus.' + state)}
          {state === 'refunded' && !!bill.refunded && <b>{money(bill.refunded)}</b>}
          {state === 'refundPending' && !!(bill.overpayment || bill.netPaid) && <b>{money(bill.overpayment || bill.netPaid!)}</b>}
          {state === 'due' && bill.balance_due != null && <b>{money(bill.balance_due)}</b>}
        </span>
      </div>
      {!detail && <button className="stay-toggle" aria-expanded={open} aria-controls={regionId}
        onClick={() => setOpen(!open)}>
        <ReceiptText size={15} />{t(open ? 'booking.collapse' : 'billing.view')}<ChevronDown size={15} />
      </button>}
    </div>
    {bill.state === 'REFUND_PENDING' && (['CANCELLED','EXPIRED'].includes(query.data.booking.state) || bill.deposit_status === 'REVIEW'
      ? <RefundPanel id={bill.booking_id} />
      : <p className="stay-note">{t('booking.manualRefund')}</p>)}
    <div id={regionId} hidden={!open}>{open && <Receipt bill={bill} detail={detail} />}</div>
  </>
}
