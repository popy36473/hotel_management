import { ArrowUpRight, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { RequestError } from './AdminFeedback'

export interface Count {
  data?: number
  error: unknown
  isPending: boolean
  isFetching: boolean
  refetch: () => unknown
}

interface Props {
  icon: LucideIcon
  title: string
  stat: Count
  to?: string
}

export function StatisticCard({ icon: Icon, title, stat, to }: Props) {
  const { t, i18n } = useTranslation()
  return (
    <article className="admin-box stat-card" aria-busy={stat.isPending}>
      <span className="stat-icon"><Icon size={23} strokeWidth={1.6} /></span>
      <div>
        <h2>{to ? <Link to={to}>{t('admin.' + title)}<ArrowUpRight size={17} /></Link> : t('admin.' + title)}</h2>
        {stat.error ? <RequestError busy={stat.isFetching} error={stat.error} retry={stat.refetch} />
          : stat.isPending || stat.data == null ? <div className="stat-loading" aria-label={t('common.loading')} />
          : <strong>{stat.data.toLocaleString(i18n.language === 'vi' ? 'vi-VN' : 'en-US')}</strong>}
      </div>
    </article>
  )
}
