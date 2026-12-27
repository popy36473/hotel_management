import { useTranslation } from 'react-i18next'
import { Tooltip as Hint } from 'antd'
import {
  BarChart, Bar, CartesianGrid, LineChart, Line, PieChart, Pie, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import type { Analytics } from '../../../hooks/admin/useAnalytics'
import { bookingStates } from '../../../services/booking/bookingService'
import { countText, percentText, type Trend } from '../../../utils/analytics'
import { formatVnd } from '../../../utils/format'
import { Panel } from './Panel'

const gold = '#b7884d'
const green = '#307b71'
const blue = '#537ba2'
const colors = { PENDING: '#ddab57', CONFIRMED: blue, CHECKED_IN: green, CHECKED_OUT: '#484b59',
  EXPIRED: '#acb4c0', CANCELLED: '#c46c59' }
const axis = { axisLine: false, tickLine: false, tick: { fontSize: 11, fill: '#717985' } }
const grid = <CartesianGrid vertical={false} stroke="#e6e9ed" strokeDasharray="3 4" />
const compact = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 })

type Mode = 'income' | 'volume' | 'mix' | 'occupancy'
const fields = {
  income: [['revenue', gold], ['receipts', green]],
  volume: [['bookings', blue]],
  mix: [['rooms', green], ['services', '#d3a266']],
  occupancy: [['occupancy', green]],
} as const

function Point({ item, mode }: { item?: Trend[number]; mode: Mode }) {
  const { t } = useTranslation()
  if (!item) return null
  return <div className="ins-tooltip">
    <strong>{item.label}</strong>
    {fields[mode].map(([key, color]) => {
      const value = item[key]
      return <div key={key}><i style={{ backgroundColor: color }} />{t('insights.' + key)}
        <b>{value == null ? '—' : typeof value === 'bigint' ? formatVnd(value, 'vi')
          : key === 'occupancy' ? percentText(value) : countText(value)}</b></div>
    })}
    {mode === 'occupancy' && item.nights && <small>{t('insights.nights', item.nights)}</small>}
  </div>
}

export default function AnalyticsChart({ report, mode }: { report: Analytics; mode: Mode | 'top' | 'status' }) {
  if (mode === 'status') return <StatusChart report={report} />
  if (mode === 'top') return <TopTypes report={report} />
  return <TrendChart report={report} mode={mode} />
}

function TrendChart({ report, mode }: { report: Analytics; mode: Mode }) {
  const { t } = useTranslation()
  const { series, billing, inventory, bookings, monthly } = report
  const usage = mode === 'occupancy'
  const volume = mode === 'volume'
  const sources = usage ? [inventory, bookings] : volume ? [bookings] : [billing]
  const barChart = mode === 'mix' || volume
  const visible = series.some(point => fields[mode].some(([key]) => usage ? point[key] != null : !!point[key]))
  const missing = series.some(point => fields[mode].some(([key]) => point[key] == null))
  const common = <>
    {grid}
    <XAxis dataKey="tick" {...axis} minTickGap={21} tickMargin={10} interval="preserveStartEnd"
      padding={barChart ? undefined : { left: 9, right: 12 }} />
    <YAxis {...axis} width={usage ? 44 : volume ? 28 : 57} allowDecimals={false} tickMargin={6}
      domain={usage ? [0, 100] : [0, 'auto']} tickFormatter={v => usage ? percentText(v) : compact.format(v)} />
    <Tooltip isAnimationActive={false} cursor={barChart ? { fill: '#f4f5f7' } : { stroke: '#b9c0c8' }}
      content={({ payload }) => <Point item={payload?.[0]?.payload} mode={mode} />} />
  </>
  return <Panel heading={t('insights.charts.' + mode)}
    hint={t('insights.' + (monthly ? 'perMonth' : 'perDay')) + (missing ? ' · ' + t('insights.incomplete') : '')}
    sources={sources} empty={!visible}>
    <div className="ins-legend">{fields[mode].map(([key, color]) =>
      <span key={key}><i style={{ backgroundColor: color }} />{t('insights.' + key)}</span>)}</div>
    <div className="ins-plot">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        {barChart ? <BarChart data={series} margin={{ left: 0, right: 8, top: 8, bottom: 3 }}>
          {common}
          {volume ? <Bar dataKey="bookings" fill={blue} radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} /> :
            <>
              <Bar dataKey="roomY" stackId="rev" fill={green} maxBarSize={32} isAnimationActive={false} />
              <Bar dataKey="serviceY" stackId="rev" fill="#d3a266" maxBarSize={32} isAnimationActive={false} />
            </>}
        </BarChart> : <LineChart data={series} margin={{ left: 0, right: 10, top: 8, bottom: 3 }}>
          {common}
          <Line dataKey={usage ? 'occupancy' : 'salesY'} stroke={usage ? green : gold} strokeWidth={2.6}
            dot={series.length <= 14 || missing ? { r: 3, fill: '#fff' } : false} isAnimationActive={false} />
          {!usage && <Line dataKey="cashY" stroke={green} strokeWidth={2.2} strokeDasharray="6 4"
            dot={series.length <= 14 || missing ? { r: 2.5, fill: '#fff' } : false} isAnimationActive={false} />}
        </LineChart>}
      </ResponsiveContainer>
    </div>
  </Panel>
}

function StatusChart({ report }: { report: Analytics }) {
  const { t } = useTranslation()
  const { bookings } = report
  const slices = bookingStates.map(state => ({
    value: bookings.data?.current[state] ?? 0, fill: colors[state], name: t('insights.states.' + state),
  }))
  const total = slices.reduce((n, s) => n + s.value, 0)
  return <Panel heading={t('insights.charts.status')} hint={t('insights.createdInPeriod')} sources={[bookings]} empty={!total}>
    <div className="ins-donut">
      <div>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 164, height: 164 }}>
          <PieChart>
            <Pie data={slices.filter(s => s.value > 0)} dataKey="value" nameKey="name" innerRadius="71%" outerRadius="96%"
              startAngle={90} endAngle={-270} paddingAngle={1} isAnimationActive={false} />
            <Tooltip isAnimationActive={false} />
          </PieChart>
        </ResponsiveContainer>
        <strong>{countText(total)}<small>{t('insights.bookings')}</small></strong>
      </div>
      <ul>{slices.map(s => <li key={s.name}>
        <i style={{ backgroundColor: s.fill }} />{s.name}
        <b>{countText(s.value)}</b><span>{percentText(s.value * 100 / total)}</span>
      </li>)}</ul>
    </div>
  </Panel>
}

function TopTypes({ report }: { report: Analytics }) {
  const { t } = useTranslation()
  const { bookings } = report
  const types = bookings.data?.topTypes ?? []
  const unknown = bookings.data?.unclassified ?? 0
  const hint = t('insights.typeHint') + (unknown ? ' · ' + t('insights.unknownType', { count: unknown }) : '')
  return <Panel heading={t('insights.charts.top')} hint={hint} sources={[bookings]} empty={!types.length}>
    <ol className="ins-rank">
      {types.map((type, i) => <li key={type.name}>
        <span>{String(i + 1).padStart(2, '0')}</span>
        <div><span>{type.name}</span>
          <Hint title={type.name + ' · ' + countText(type.count) + ' ' + t('insights.bookings')}
            trigger={['focus', 'hover', 'click']}>
            <div tabIndex={0} role="img" aria-label={type.name + ' · ' + countText(type.count)}>
              <i style={{ width: type.count * 100 / types[0].count + '%' }} />
            </div>
          </Hint>
        </div>
        <strong>{countText(type.count)}</strong>
      </li>)}
    </ol>
  </Panel>
}
