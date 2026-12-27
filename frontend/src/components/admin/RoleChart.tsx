import type { Count } from './StatisticCard'
import { useTranslation } from 'react-i18next'
import { Skeleton } from 'antd'
import { RequestError } from './AdminFeedback'

interface Props {
  total: Count
  customers: Count
  receptionists: Count
  administrators: Count
  refresh: () => void
}

export function RoleChart({ total, customers, receptionists, administrators, refresh }: Props) {
  const { t, i18n } = useTranslation()
  const counts = [total, customers, receptionists, administrators]
  const failed = counts.find((q) => q.error)
  if (failed) return <RequestError busy={failed.isFetching} error={failed.error} retry={refresh} />
  if (counts.some((q) => q.isPending)) return <Skeleton active />
  if (!total.data) return <p className="admin-empty">{t('admin.noUsers')}</p>
  const sum = total.data
  const series = [
    { role: 'CUSTOMER', value: customers.data!, color: '#b89564' },
    { role: 'RECEPTIONIST', value: receptionists.data!, color: '#303a42' },
    { role: 'ADMIN', value: administrators.data!, color: '#96afa9' },
  ]
  if (series.reduce((n, item) => n + item.value, 0) !== sum) {
    return <p className="admin-empty">{t('admin.changed')}</p>
  }
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 1 })
  return (
    <div className="role-breakdown">
      <div className="role-ring" aria-hidden="true">
        <svg viewBox="0 0 120 120">
          {series.map(({ role, value, color }, index) => {
            const before = series.slice(0, index).reduce((n, item) => n + item.value, 0)
            return <circle key={role} cx="60" cy="60" r="52" fill="none" stroke={color} strokeWidth={13}
              pathLength="100" strokeDasharray={`${value * 100 / sum} 100`} strokeDashoffset={-before * 100 / sum} />
          })}
        </svg>
        <div><strong>{sum.toLocaleString(i18n.language)}</strong><span>{t('admin.accounts')}</span></div>
      </div>
      <ul>
        {series.map(({ role, value, color }) => (
          <li key={role}>
            <i style={{ backgroundColor: color }} />
            <span>{t('auth.' + role)}</span>
            <strong>{value.toLocaleString(i18n.language)}</strong>
            <span>{percent.format(value / sum)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
