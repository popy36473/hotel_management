import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  ArrowDownRight, ArrowUpRight, BedDouble, CalendarCheck2, CalendarDays, CalendarX2, CircleDollarSign,
  Clock3, HandCoins, Hourglass, ReceiptText, Wallet, type LucideIcon,
} from 'lucide-react'
import type { Analytics } from '../../../hooks/admin/useAnalytics'
import { change, countText, percentText, type Kpi } from '../../../utils/analytics'
import { displayDay } from '../../../utils/analyticsDates'
import { formatVnd } from '../../../utils/format'

interface MetricProps {
  icon: LucideIcon
  label: string
  value: Kpi
  previous: Kpi
  loading: boolean
  failed?: boolean
  unit?: 'money' | 'percent'
  hint?: string
}

function Metric({ icon: Icon, label, value, previous, loading, failed, unit, hint }: MetricProps) {
  const { t } = useTranslation()
  const delta = change(value, previous)
  const text = failed ? t('insights.unavailable') : value == null ? t('insights.noData')
    : unit === 'money' ? formatVnd(value, 'vi')
      : unit === 'percent' ? percentText(Number(value)) : countText(Number(value))
  return <article className="admin-box ins-metric" aria-busy={loading}>
    <h2><span><Icon size={17} strokeWidth={1.8} /></span>{t('insights.' + label)}</h2>
    {loading ? <div className="stat-loading" /> :
      <strong className={failed || value == null ? 'ins-missing' : text.length > 16 ? 'ins-large' : undefined}>{text}</strong>}
    <div>
      {delta != null && !loading && !failed &&
        <span className={'ins-delta ' + (delta > 0 ? 'up' : delta < 0 ? 'down' : '')}
          title={t('insights.vs')} aria-label={t('insights.delta', { n: percentText(delta) })}>
          {delta > 0 ? <ArrowUpRight size={13} /> : delta < 0 ? <ArrowDownRight size={13} /> : null}
          {percentText(Math.abs(delta))}
        </span>}
      {hint ?? (delta != null && !failed ? t('insights.vs') : t('insights.createdInPeriod'))}
    </div>
  </article>
}

export function MoneyMetrics({ report, revenueOnly = false }: { report: Analytics; revenueOnly?: boolean }) {
  const { current, prior, billing, bookings, inventory } = report
  const { t } = useTranslation()
  const state = { loading: billing.isPending, failed: billing.isError, unit: 'money' as const }
  const since = inventory.error ? null : inventory.data?.trackingSince
  const occupancyHint = since && bookings.data && since > bookings.data.from
    ? t('insights.capacitySince', { date: displayDay(since) }) : t('insights.usageHint')
  const history = billing.data?.history
  const incomplete = history && (history.undatedPayments > 0 || history.undatedCheckouts > 0)
  return <>
    <div className={revenueOnly ? 'ins-metrics ins-revenue' : 'ins-metrics'}>
      <Metric icon={CircleDollarSign} label="revenue" value={current.revenue} previous={prior.revenue}
        hint={t('insights.completed')} {...state} />
      <Metric icon={Wallet} label="receipts" value={current.receipts} previous={prior.receipts}
        hint={t('insights.captured')} {...state} />
      <Metric icon={HandCoins} label="due" value={current.due} previous={prior.due}
        hint={t('insights.balanceHint')} {...state} />
      {!revenueOnly && <Metric icon={BedDouble} label="occupancy" value={current.occupancy} previous={prior.occupancy}
        unit="percent" loading={bookings.isPending || inventory.isPending}
        failed={bookings.isError || inventory.isError}
        hint={current.nights ? t('insights.nights', current.nights) : occupancyHint} />}
    </div>
    {!billing.error && billing.data?.breakdown && <div className="ins-metrics ins-breakdown">
      {(['deposits','finals','cash','payos','outstanding'] as const).map((key,i) =>
        <article className="admin-box ins-metric" key={key}>
          <h2>{['Đã thu cọc','Thu cuối kỳ','Tiền mặt','Chuyển khoản payOS','Công nợ hiện tại'][i]}</h2>
          <strong>{i < 4 && current.receipts == null ? t('insights.noData') : formatVnd(billing.data!.breakdown![key], 'vi')}</strong>
          <div>{i === 4 ? 'Đơn đã cọc còn thiếu tiền' : 'Trong kỳ đã chọn'}</div>
        </article>)}
    </div>}
    {!billing.error && billing.data?.refunds && <div className="ins-metrics ins-refunds">
      {(['allocated','unallocated','net'] as const).map(key =>
        <article className="admin-box ins-metric" key={key}>
          <h2>{t('refundReport.' + key)}</h2>
          <strong>{key === 'net' && current.receipts == null ? t('insights.noData') : formatVnd(billing.data!.refunds![key], 'vi')}</strong>
          <div>{t('refundReport.' + key + 'Help')}</div>
        </article>)}
    </div>}
    {history && !billing.error && (incomplete || !!history.awaitingReview) &&
      <div className="ins-history">
        {incomplete && <p><Clock3 size={15} />{t('insights.history', {
          date: displayDay(billing.data!.trackingSince), bookings: history.undatedCheckouts,
          count: history.undatedPayments, amount: formatVnd(history.undatedPaid, 'vi'),
        })}</p>}
        {!!history.awaitingReview && <p><ReceiptText size={15} />
          <Link to="/admin/reconciliation">
            {t('insights.review', { count: history.awaitingReview })}
          </Link></p>}
      </div>}
  </>
}

export function BookingMetrics({ report }: { report: Analytics }) {
  const { bookings } = report
  const data = bookings.data
  const state = { loading: bookings.isPending, failed: bookings.isError }
  const total = (counts = {}) => Object.values<number>(counts).reduce((a, b) => a + b, 0)
  return <div className="ins-metrics ins-orders">
    <Metric icon={CalendarDays} label="orders" value={total(data?.current)} previous={total(data?.previous)} {...state} />
    <Metric icon={Hourglass} label="pending" value={data?.current.PENDING ?? 0} previous={data?.previous.PENDING ?? 0} {...state} />
    <Metric icon={CalendarCheck2} label="confirmed" value={data?.current.CONFIRMED ?? 0} previous={data?.previous.CONFIRMED ?? 0} {...state} />
    <Metric icon={CalendarX2} label="cancelled" value={data?.current.CANCELLED ?? 0} previous={data?.previous.CANCELLED ?? 0} {...state} />
  </div>
}
