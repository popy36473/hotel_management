import { useState } from 'react'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { Analytics } from '../../../hooks/admin/useAnalytics'
import { displayDay, displayTime, hotelDay } from '../../../utils/analyticsDates'
import { formatVnd } from '../../../utils/format'
import { Panel } from './Panel'

const tabs = ['latest', 'arrivals', 'departures', 'payments'] as const
const invoice = '/admin/invoices/'
const short = (id: string) => id.slice(0, 8).toUpperCase()
const time = (iso: string) => displayDay(hotelDay(new Date(iso))) + ' · ' + displayTime(iso)

export function Activity({ report, paymentsOnly = false }: { report: Analytics; paymentsOnly?: boolean }) {
  const { t } = useTranslation()
  const { bookings, desk, billing } = report
  const [selected, setTab] = useState<typeof tabs[number]>('latest')
  const tab = paymentsOnly ? 'payments' : selected
  const payments = tab === 'payments'
  const today = tab === 'arrivals' || tab === 'departures'
  const source = payments ? billing : today ? desk : bookings
  const stays = today ? desk.data?.[tab] : bookings.data?.latest
  const receipts = billing.data?.latest
  const hint = today
    ? displayDay(desk.data?.today ?? hotelDay()) + (desk.data?.namesUnavailable ? ' · ' + t('insights.nameError') : '')
    : t('insights.inPeriod')
  return <Panel heading={t(paymentsOnly ? 'insights.tabs.payments' : 'insights.activity')} hint={hint} sources={[source]}
    action={!paymentsOnly && <div className="ins-tabs" role="group" aria-label={t('insights.activity')}>
      {tabs.map(key => <button key={key} type="button" aria-pressed={tab === key}
        onClick={() => setTab(key)}>{t('insights.tabs.' + key)}</button>)}
    </div>} empty={payments ? !receipts?.length : !stays?.length}>
    <ul className="ins-log">
      {payments ? receipts?.map(receipt => <li key={receipt.bookingId + receipt.creditedAt + receipt.purpose}>
        <Link to={invoice + receipt.bookingId}>
          <span><b>{receipt.purpose === 'FINAL_PAYMENT' ? 'Cuối kỳ · ' + receipt.method : t('insights.deposit')}</b><small>{time(receipt.creditedAt)}</small></span>
          <span title={receipt.bookingId}>#{short(receipt.bookingId)}</span>
          <strong>{formatVnd(receipt.amount, 'vi')}</strong>
          <span className={'ins-badge ' + (receipt.underReview ? 'PENDING' : 'success')}>
            {t(receipt.underReview ? 'billing.state.REFUND_PENDING' : 'insights.paid')}
          </span>
          <ChevronRight size={16} />
        </Link>
      </li>) : stays?.map(r => <li key={r.id}>
        <Link to={'/admin/bookings?q=' + r.id}>
          <span><b>{today && desk.data?.names[String(r.customer)] || t('billing.customerId') + ' #' + r.customer}</b>
            <small title={r.id}>#{short(r.id)} {r.roomNumber && ' · ' + t('inventory.roomNumber') + ' ' + r.roomNumber}</small></span>
          <span><small>{t('billing.stay')}</small>{displayDay(r.arrival)} – {displayDay(r.departure)}</span>
          <span><small>{t('insights.created')}</small>{time(r.created)}</span>
          <span className={'ins-badge ' + r.state}>{t('insights.states.' + r.state)}</span>
          <ChevronRight size={16} />
        </Link>
      </li>)}
    </ul>
  </Panel>
}

export function Outstanding({ report }: { report: Analytics }) {
  const { t } = useTranslation()
  const { billing } = report
  const rows = billing.data?.outstanding
  return <Panel heading={t('insights.outstanding')} hint={t('insights.unpaidHint')} sources={[billing]}
    action={<Link className="ins-go" to="/admin/invoices" aria-label={t('billing.title')}><ArrowRight size={17} /></Link>}
    empty={!rows?.length}>
    <ul className="ins-balances">
      {rows?.map(r => <li key={r.bookingId}>
        <Link to={invoice + r.bookingId}>
          <span title={r.bookingId}>#{short(r.bookingId)}<small>{t('billing.state.' + r.state)}</small></span>
          <strong>{formatVnd(r.due, 'vi')}</strong><ChevronRight size={15} />
        </Link>
      </li>)}
    </ul>
  </Panel>
}
