import { useId, useState } from 'react'
import { ArrowRight, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { UseFormRegisterReturn } from 'react-hook-form'

interface InputProps {
  registration: UseFormRegisterReturn
  error?: string
  label: string
  autoComplete: 'email' | 'current-password' | 'new-password'
}

export function AuthInput({ registration, error, label, autoComplete }: InputProps) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  const id = useId()
  const email = autoComplete === 'email'
  const Icon = visible ? EyeOff : Eye
  return (
    <div className="auth-field">
      <label htmlFor={id}>{t(label)}</label>
      <div className="auth-control">
        <input id={id} type={email ? 'email' : visible ? 'text' : 'password'} {...registration}
          required autoComplete={autoComplete} spellCheck={false} autoCapitalize="none"
          aria-invalid={!!error} aria-describedby={error ? id + '-error' : undefined} />
        {!email && <button className="icon-button" type="button" aria-controls={id}
          aria-label={t(visible ? 'auth.hide' : 'auth.show') + ' · ' + t(label)}
          onClick={() => setVisible(!visible)}><Icon size={19} strokeWidth={1.5} /></button>}
      </div>
      {error && <p id={id + '-error'} role="alert" className="field-error">{t(error)}</p>}
    </div>
  )
}

export function AuthSubmit({ label, busy, error }: { label: string; busy: boolean; error?: string }) {
  const { t } = useTranslation()
  return (
    <>
      {error && <p className="auth-error field-error" role="alert">{t(error)}</p>}
      <button type="submit" className="button button-dark auth-submit" disabled={busy} aria-busy={busy}>
        {t(busy ? 'auth.processing' : label)}
        {busy ? <LoaderCircle className="animate-spin" size={18} /> : <ArrowRight size={18} strokeWidth={1.5} />}
      </button>
    </>
  )
}
