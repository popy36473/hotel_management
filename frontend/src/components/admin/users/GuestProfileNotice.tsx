import { LockKeyhole } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function GuestProfileNotice() {
  const { t } = useTranslation()
  return (
    <p className="guest-profile-notice">
      <LockKeyhole size={16} aria-hidden="true" />
      {t('guests.profileAccess')}
    </p>
  )
}
