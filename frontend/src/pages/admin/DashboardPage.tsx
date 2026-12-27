import { lazy, Suspense, useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Modal, Skeleton } from 'antd'
import { ArrowRight, BedDouble, CircleHelp, Clock3, ConciergeBell, DoorOpen, KeyRound, UserRound, Users } from 'lucide-react'
import { Photo } from '../../components/common/Photo'
import { RefreshButton, RequestError } from '../../components/admin/AdminFeedback'
import { StatisticCard } from '../../components/admin/StatisticCard'
import { RoleChart } from '../../components/admin/RoleChart'
import { UserAvatar, RoleTag } from '../../components/admin/users/UserIdentity'
import { useDashboard } from '../../hooks/admin/useDashboard'
import { useAnalytics } from '../../hooks/admin/useAnalytics'
import { DateFilter } from '../../components/admin/analytics/DateFilter'
import { BookingMetrics, MoneyMetrics } from '../../components/admin/analytics/Metrics'
import { LiveInventory } from '../../components/admin/analytics/LiveInventory'
import { Activity, Outstanding } from '../../components/admin/analytics/Activity'
import { displayDay, displayTime, hotelDay, presetPeriod, previousPeriod, type Preset } from '../../utils/analyticsDates'
import { usePageTitle } from '../../hooks/usePageTitle'
import { formatVnd } from '../../utils/format'
import { roomPhoto } from '../../utils/photos'
import '../../styles/admin-analytics.css'

// Fetch reports immediately. The plotting library can load independently of the cards and tables.
const AnalyticsChart = lazy(() => import('../../components/admin/analytics/Charts'))

function Chart(props: ComponentProps<typeof AnalyticsChart>) {
  return <Suspense fallback={<section className="admin-box ins-panel"><Skeleton active /></section>}>
    <AnalyticsChart {...props} />
  </Suspense>
}

function CalculationGuide({ revenueOnly }: { revenueOnly: boolean }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const topics = revenueOnly ? ['revenue', 'receipts', 'due', 'period']
    : ['revenue', 'receipts', 'due', 'orders', 'occupancy', 'free', 'period']
  return <>
    <button type="button" className="ins-guide-link" onClick={() => setOpen(true)}>
      <CircleHelp size={15} />{t('insights.guide.title')}
    </button>
    <Modal title={t('insights.guide.title')} open={open} onCancel={() => setOpen(false)} footer={null}>
      <dl className="ins-guide">
        {topics.map(key =>
          <div key={key}><dt>{t('insights.' + key)}</dt><dd>{t('insights.guide.' + key)}</dd></div>)}
      </dl>
    </Modal>
  </>
}

function useReport(revenueOnly: boolean) {
  const [today, setToday] = useState(hotelDay)
  const [preset, setPreset] = useState<Preset>('month')
  const [custom, setCustom] = useState(() => presetPeriod('month'))
  const period = preset === 'custom' ? custom : presetPeriod(preset, today)
  const report = useAnalytics(period, today, revenueOnly)
  useEffect(() => {
    const tick = () => setToday(hotelDay())
    const timer = window.setInterval(tick, 60_000)
    window.addEventListener('focus', tick)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', tick) }
  }, [])
  return { report, revenueOnly, today, setToday, period, preset, setPreset, setCustom }
}

function ReportLayout({ controls, stats, children }: {
  controls: ReturnType<typeof useReport>
  stats?: ReturnType<typeof useDashboard>
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { report, revenueOnly, today, setToday, period, preset, setPreset, setCustom } = controls
  const previous = previousPeriod(period)
  usePageTitle(t(revenueOnly ? 'admin.revenue' : 'auth.ADMINHome'))
  const refresh = () => { setToday(hotelDay()); stats?.refresh(); report.refresh() }
  return (
    <>
      <div className="admin-heading ins-heading-main">
        <div>
          <h1>{t(revenueOnly ? 'admin.revenue' : 'admin.overview')}</h1>
          <p><Clock3 size={14} />{report.lastUpdate > 0 && t('insights.updated', { time: displayTime(report.lastUpdate) }) + ' · '}GMT+7</p>
        </div>
        <div className="ins-controls">
          <DateFilter value={preset} period={period} today={today} apply={(value, range) => {
            setPreset(value); setCustom(range)
          }} />
          <RefreshButton busy={stats?.refreshing || report.busy} refresh={refresh} />
        </div>
      </div>
      <div className="insights">
        <div className="ins-range">
          <strong>{displayDay(period.from)} – {displayDay(period.to)}</strong>
          <span>{t('insights.compare')} {displayDay(previous.from)} – {displayDay(previous.to)}</span>
          <CalculationGuide revenueOnly={revenueOnly} />
        </div>
        {!!report.failures.length && <div className="ins-alert" role="alert">
          {t('insights.failed', { sources: report.failures.map(s => t('insights.sources.' + s)).join(', ') })}
          <button type="button" disabled={report.busy} onClick={report.refresh}>{t('common.retry')}</button>
        </div>}
        <MoneyMetrics report={report} revenueOnly={revenueOnly} />
        {children}
      </div>
    </>
  )
}

export default function DashboardPage({ revenueOnly = false }: { revenueOnly?: boolean }) {
  const controls = useReport(revenueOnly)
  const { report } = controls
  if (!revenueOnly) return <Overview controls={controls} />
  return <ReportLayout controls={controls}>
    <div className="ins-pair">
      <Chart report={report} mode="income" />
      <Chart report={report} mode="mix" />
    </div>
    <Activity report={report} paymentsOnly />
    <Outstanding report={report} />
  </ReportLayout>
}

function Overview({ controls }: { controls: ReturnType<typeof useReport> }) {
  const { t, i18n } = useTranslation()
  const { report } = controls
  const stats = useDashboard(report.inventory)
  const { latest, prices } = stats
  return (
    <>
      <ReportLayout controls={controls} stats={stats}>
        <div className="ins-pair">
          <Chart report={report} mode="income" />
          <LiveInventory report={report} />
        </div>
        <BookingMetrics report={report} />
        <div className="ins-pair">
          <Chart report={report} mode="volume" />
          <Chart report={report} mode="status" />
          <Chart report={report} mode="occupancy" />
          <Chart report={report} mode="top" />
          <Chart report={report} mode="mix" />
          <Outstanding report={report} />
        </div>
        <Activity report={report} />
      </ReportLayout>
      <h2 className="ins-directory">{t('insights.directory')}</h2>
      <div className="stats-grid">
        <StatisticCard title="totalUsers" icon={Users} stat={stats.accounts} to="/admin/users" />
        <StatisticCard title="customerCount" icon={UserRound} stat={stats.customers} to="/admin/users?role=CUSTOMER" />
        <StatisticCard title="deskCount" icon={ConciergeBell} stat={stats.receptionists} to="/admin/users?role=RECEPTIONIST" />
        <StatisticCard title="totalRooms" icon={DoorOpen} stat={stats.rooms} to="/admin/rooms" />
        <StatisticCard title="totalTypes" icon={BedDouble} stat={stats.categories} to="/admin/room-types" />
        <StatisticCard title="active" icon={KeyRound} stat={stats.active} to="/admin/rooms?status=ACTIVE" />
      </div>
      <div className="dashboard-grid">
        <section className="admin-box recent-users">
          <div className="box-heading">
            <h2>{t('admin.latest')}</h2>
            <Link to="/admin/users">{t('admin.viewAll')}<ArrowRight size={15} /></Link>
          </div>
          {latest.error ? <RequestError busy={latest.isFetching} error={latest.error} retry={latest.refetch} />
            : latest.isPending ? <Skeleton active />
            : !latest.data.content.length ? <p className="admin-empty">{t('admin.noUsers')}</p> :
              <ul>{latest.data.content.map((user) => (
                <li key={user.id}>
                  <UserAvatar account={user} />
                  <div><strong>{user.email}</strong><span>{t('admin.id')} #{user.id}</span></div>
                  <RoleTag role={user.role} />
                </li>
              ))}</ul>}
        </section>
        <section className="admin-box">
          <div className="box-heading"><h2>{t('admin.distribution')}</h2></div>
          <RoleChart total={stats.accounts} customers={stats.customers} receptionists={stats.receptionists}
            administrators={stats.administrators} refresh={stats.refresh} />
        </section>
      </div>
      <section className="admin-box room-prices">
        <div className="box-heading"><h2>{t('admin.rates')}</h2>
          <Link to="/admin/room-types">{t('admin.viewAll')}<ArrowRight size={15} /></Link></div>
        {prices.error ? <RequestError busy={prices.isFetching} error={prices.error} retry={prices.refetch} />
          : prices.isPending || !prices.data ? <Skeleton active />
          : !prices.data.length ? <p className="admin-empty">{t('types.empty')}</p> :
            <ul>{prices.data.map(({ id, name, pricePerNight }) => (
              <li key={id}>
                <Photo photo={roomPhoto(name)} alt={t('photos.roomType', { type: name })} sizes="86px" />
                <div><span>{name}</span><strong>{formatVnd(pricePerNight, i18n.language)}</strong></div>
              </li>
            ))}</ul>}
      </section>
    </>
  )
}
