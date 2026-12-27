import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BedDouble, CircleAlert, RefreshCw } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { errorKey } from '../../services/api/client'

export function Loading({ count = 3 }: { count?: number }) {
  const { t } = useTranslation()
  return (
    <div role="status" className={count === 1 ? 'loading single' : 'loading room-grid'}>
      <span className="sr-only">{t('common.loading')}</span>
      {Array.from({ length: count }, (_, i) => (
        <div className="skeleton" key={i} aria-hidden="true"><div /><div /><div /></div>
      ))}
    </div>
  )
}

interface QueryErrorProps {
  error: unknown
  retry: () => void
  availability?: boolean
  loginReturnTo?: string
  children?: ReactNode
  compact?: boolean
}

export function QueryError({ error, retry, availability, loginReturnTo, children, compact }: QueryErrorProps) {
  const { t } = useTranslation()
  const { pathname, search } = useLocation()
  const message = errorKey(error, availability)
  return (
    <div className={`query-state error-state${compact ? ' compact' : ''}`} role="alert">
      <CircleAlert size={compact ? 19 : 30} strokeWidth={1.5} aria-hidden="true" />
      <p>{t(message)}</p>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <button className="text-action" type="button" onClick={() => retry()}>
          <RefreshCw size={15} aria-hidden="true" />{t('common.retry')}
        </button>
        {message === 'errors.availabilityRestricted' &&
          <Link to="/login" state={{ from: loginReturnTo ?? pathname + search }} className="text-action">{t('nav.login')}</Link>}
        {children}
      </div>
    </div>
  )
}

export function EmptyState({ message, children }: { message: string; children?: ReactNode }) {
  return (
    <div className="query-state" role="status">
      <BedDouble size={36} strokeWidth={1.3} aria-hidden="true" />
      <p>{message}</p>
      {children}
    </div>
  )
}
