import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Skeleton } from 'antd'
import { ChartNoAxesColumn } from 'lucide-react'
import { RequestError } from '../AdminFeedback'

type Source = { isPending: boolean; isFetching: boolean; error: unknown; refetch: () => unknown }

export function Panel({ heading, hint, sources, empty, children, action }: {
  heading: string; hint?: string; sources: Source[]; empty: boolean; children: ReactNode; action?: ReactNode
}) {
  const { t } = useTranslation()
  const failed = sources.find(s => s.error)
  return <section className="admin-box ins-panel" aria-label={heading} aria-busy={sources.some(s => s.isFetching)}>
    <div className="ins-heading">
      <div><h2>{heading}</h2>{hint && <p>{hint}</p>}</div>{action}
    </div>
    {failed ? <RequestError busy={failed.isFetching} error={failed.error} retry={failed.refetch} />
      : sources.some(s => s.isPending) ? <Skeleton active title={false} paragraph={{ rows: 5 }} />
        : empty ? <div className="ins-empty"><ChartNoAxesColumn size={23} />{t('insights.noData')}</div>
        : children}
  </section>
}
