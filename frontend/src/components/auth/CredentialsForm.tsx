import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useLocation, useNavigate } from 'react-router-dom'
import { loginSchema, registerSchema } from '../../utils/authForm'
import { authService } from '../../services/auth/authService'
import { acceptSession } from '../../stores/authStore'
import { useAuthSubmit } from '../../hooks/useAuthSubmit'
import type { Credentials } from '../../types/auth'
import { AuthInput, AuthSubmit } from './AuthFields'

type Values = Credentials & { confirmPassword?: string }

export function CredentialsForm({ registering }: { registering: boolean }) {
  const navigate = useNavigate()
  const { state } = useLocation()
  const { register, handleSubmit, setError, formState: { isSubmitting, errors } } = useForm<Values>({
    resolver: zodResolver(registering ? registerSchema : loginSchema),
    defaultValues: { email: typeof state?.registered === 'string' ? state.registered : '' },
  })
  const submit = useAuthSubmit(registering ? 'register' : 'login', setError, async ({ email, password }) => {
    if (registering) {
      await authService.register({ email, password })
      void navigate('/login', { replace: true, state: { registered: email, from: state?.from } })
    } else {
      acceptSession(await authService.login({ email, password }), true)
    }
  })

  return (
    <form className="auth-form" onSubmit={handleSubmit(submit)} noValidate>
      <AuthInput registration={register('email')} label="auth.email" autoComplete="email" error={errors.email?.message} />
      <AuthInput registration={register('password')} label="auth.password" error={errors.password?.message}
        autoComplete={registering ? 'new-password' : 'current-password'} />
      {registering && <AuthInput registration={register('confirmPassword')} label="auth.confirm"
        autoComplete="new-password" error={errors.confirmPassword?.message} />}
      <AuthSubmit label={registering ? 'auth.register' : 'nav.login'} busy={isSubmitting} error={errors.root?.message} />
    </form>
  )
}
