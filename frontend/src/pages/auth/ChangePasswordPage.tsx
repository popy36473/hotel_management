import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AuthInput, AuthSubmit } from '../../components/auth/AuthFields'
import { useAuthSubmit } from '../../hooks/useAuthSubmit'
import { usePageTitle } from '../../hooks/usePageTitle'
import { authService } from '../../services/auth/authService'
import { clearSession, useAuthStore } from '../../stores/authStore'
import { changeSchema } from '../../utils/authForm'

export default function ChangePasswordPage() {
  const { t } = useTranslation()
  usePageTitle(t('auth.change'))
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(changeSchema),
  })
  const submit = useAuthSubmit('change', setError, async (input) => {
    const { generation } = useAuthStore.getState()
    await authService.changePassword(input)
    if (generation === useAuthStore.getState().generation) {
      clearSession('changed', '/login')
    }
  })

  return (
    <div className="change-page">
      <div className="auth-panel">
        <Link className="text-action back-link" to="/account"><ArrowLeft size={17} />{t('auth.account')}</Link>
        <h1>{t('auth.change')}</h1>
        <p className="auth-intro">{t('auth.changeInfo')}</p>
        <form className="auth-form" onSubmit={handleSubmit(submit)} noValidate>
          <AuthInput registration={register('oldPassword')} label="auth.old" autoComplete="current-password"
            error={errors.oldPassword?.message} />
          <AuthInput registration={register('newPassword')} label="auth.new" autoComplete="new-password"
            error={errors.newPassword?.message} />
          <AuthInput registration={register('confirmPassword')} label="auth.confirmNew" autoComplete="new-password"
            error={errors.confirmPassword?.message} />
          <AuthSubmit label="auth.change" busy={isSubmitting} error={errors.root?.message} />
        </form>
      </div>
    </div>
  )
}
