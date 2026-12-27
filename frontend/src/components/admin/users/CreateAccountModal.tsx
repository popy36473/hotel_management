import { Modal } from 'antd'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { AuthInput } from '../../auth/AuthFields'
import { LanguageSwitch } from '../../common/LanguageSwitch'
import { useAuthSubmit } from '../../../hooks/useAuthSubmit'
import { useAccountMutation } from '../../../hooks/admin/useUsers'
import { registerSchema } from '../../../utils/authForm'
import { userService } from '../../../services/admin/userService'
import { authService } from '../../../services/auth/authService'

interface Props {
  role: 'CUSTOMER' | 'RECEPTIONIST'
  close: () => void
  onCreated: () => void
}

export function CreateAccountModal({ role, close, onCreated }: Props) {
  const { t } = useTranslation()
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registerSchema),
  })
  // Registration creates a CUSTOMER without signing in or replacing the admin session.
  const customer = role === 'CUSTOMER'
  const create = useAccountMutation(customer ? authService.register : userService.createReceptionist)
  const busy = isSubmitting || create.isPending
  const submit = useAuthSubmit('createAccount', setError, async ({ email, password }) => {
    try {
      await create.mutateAsync({ email, password })
      onCreated()
    } finally {
      create.reset()
    }
  })
  return (
    <Modal title={t(customer ? 'guests.create' : 'admin.create')} open centered footer={null} closable={!busy} keyboard={!busy}
      mask={{ closable: false }} onCancel={close} className="admin-modal">
      <div className="admin-form-help"><p>{t('auth.createInfo')}</p><LanguageSwitch /></div>
      <form className="auth-form" noValidate onSubmit={handleSubmit(submit)}>
        <AuthInput registration={register('email')} label="auth.email" autoComplete="email" error={errors.email?.message} />
        <AuthInput registration={register('password')} label="auth.password" autoComplete="new-password" error={errors.password?.message} />
        <AuthInput registration={register('confirmPassword')} label="auth.confirm" autoComplete="new-password" error={errors.confirmPassword?.message} />
        {errors.root?.message && <p className="field-error" role="alert">{t(errors.root.message)}</p>}
        <div className="admin-modal-actions">
          <button type="button" className="admin-btn" disabled={busy} onClick={close}>{t('admin.cancel')}</button>
          <button className="admin-btn primary" type="submit" disabled={busy}>{t(busy ? 'auth.processing' : 'admin.submit')}</button>
        </div>
      </form>
    </Modal>
  )
}
