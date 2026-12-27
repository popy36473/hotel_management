import { useTranslation } from 'react-i18next'
import { CheckCircle2, CircleAlert, Plus, RefreshCw, X } from 'lucide-react'
import { authErrors } from '../../utils/authForm'

interface ErrorProps {
  error: unknown
  retry: () => void
  account?: boolean
  busy?: boolean
}

export function RequestError({ error, retry, account, busy }: ErrorProps) {
  const { t } = useTranslation()
  const { root, fields } = authErrors(error, account ? 'user' : 'admin')
  return (
    <div role="alert" className="admin-error">
      <span><CircleAlert size={16} />{t(root || Object.values(fields)[0] || 'auth.invalid')}</span>
      <button type="button" disabled={busy} onClick={() => retry()}>{t('common.retry')}</button>
    </div>
  )
}

export function RefreshButton({ busy, refresh }: { busy: boolean; refresh: () => void }) {
  const { t } = useTranslation()
  return (
    <button type="button" className="admin-btn" disabled={busy} onClick={refresh} aria-label={t('admin.refresh')}>
      <RefreshCw size={16} strokeWidth={1.75} className={busy ? 'animate-spin' : ''} />
      <span>{t('admin.refresh')}</span>
    </button>
  )
}

interface HeadingProps {
  section: 'inventory' | 'roomTypes'
  filtered: boolean
  total?: number
  create: () => void
  success: string
  dismiss: () => void
}

export function InventoryHeading({ section, filtered, total, create, success, dismiss }: HeadingProps) {
  const { t } = useTranslation()
  return (
    <>
      <div className="admin-heading users-heading">
        <div>
          <h1>{t(section + '.manage')}</h1>
          {total !== undefined && <p>{t(filtered ? 'roomTypes.matches' : section + '.total', { total })}</p>}
        </div>
        <button type="button" className="admin-btn primary" onClick={create}>
          <Plus size={17} />{t(section + '.create')}
        </button>
      </div>
      {success && <div role="status" className="admin-success">
        <CheckCircle2 size={18} />{t(success)}
        <button aria-label={t('common.close')} onClick={dismiss}><X size={16} /></button>
      </div>}
    </>
  )
}
