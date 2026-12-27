import { Modal } from 'antd'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account } from '../../../types/auth'
import { authErrors } from '../../../utils/authForm'
import { canDelete } from '../../../utils/userSearch'
import { useAuthStore } from '../../../stores/authStore'
import { userService } from '../../../services/admin/userService'
import { useAccountMutation } from '../../../hooks/admin/useUsers'

interface Props { user: Account; close: () => void; onDeleted: () => void }

export function DeleteUserModal({ user, close, onDeleted }: Props) {
  const { t } = useTranslation()
  const actor = useAuthStore((s) => s.user)
  const lock = useRef(false)
  const { mutate, isPending, error } = useAccountMutation(userService.remove)
  const allowed = canDelete(actor, user)
  function confirm() {
    if (!allowed || lock.current) return
    lock.current = true
    mutate(user.id, { onSuccess: onDeleted, onSettled: () => { lock.current = false } })
  }
  return (
    <Modal title={t('admin.confirmTitle')} open centered onCancel={close} mask={{ closable: false }}
      closable={!isPending} keyboard={!isPending} className="admin-modal" footer={null}>
      <p>{t('admin.confirmText', { email: user.email })}</p>
      <p>{t('admin.warning')}</p>
      {user.role === 'CUSTOMER' && <p>{t('guests.deleteNote')}</p>}
      {error && <p role="alert" className="field-error">{t(authErrors(error, 'user').root || 'auth.invalid')}</p>}
      <div className="admin-modal-actions">
        <button type="button" className="admin-btn" onClick={close} disabled={isPending}>{t('admin.cancel')}</button>
        <button type="button" className="admin-btn danger" onClick={confirm} disabled={!allowed || isPending}>
          {t(isPending ? 'auth.processing' : 'admin.confirm')}
        </button>
      </div>
    </Modal>
  )
}
