import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useEffect } from 'react'
import { useAuthStore } from '../../stores/authStore'

export function SessionNotice() {
  const notice = useAuthStore((state) => state.notice)
  const { t } = useTranslation()
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => useAuthStore.setState({ notice: null }), 8500)
    return () => window.clearTimeout(timer)
  }, [notice])
  if (!notice) return null
  return (
    <div className="session-notice" role="status">
      {t('auth.' + notice)}
      <button className="icon-button" aria-label={t('common.close')} onClick={() => useAuthStore.setState({ notice: null })}>
        <X size={18} />
      </button>
    </div>
  )
}
