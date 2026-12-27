import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useAuthSubmit } from '../../../hooks/useAuthSubmit'
import type { RoomType } from '../../../types/room'
import { roomTypeForm, type RoomTypeInput } from '../../../utils/roomTypeForm'
import { LanguageSwitch } from '../../common/LanguageSwitch'

interface Props {
  type?: RoomType
  close: () => void
  save: (input: RoomTypeInput) => Promise<void>
}

export function RoomTypeForm({ type, close, save }: Props) {
  const { t } = useTranslation()
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(roomTypeForm),
    defaultValues: {
      name: type?.name ?? '',
      capacity: type?.capacity.toString() ?? '',
      pricePerNight: type?.pricePerNight.toString() ?? '',
      amenities: type?.amenities ?? '',
      description: type?.description ?? '',
    },
  })
  const submit = useAuthSubmit('roomType', setError, save)

  function field(name: keyof RoomTypeInput) {
    const multiline = name === 'amenities' || name === 'description'
    const id = 'room-type-' + name
    const error = errors[name]?.message
    const props = {
      ...register(name), id, disabled: isSubmitting,
      'aria-invalid': !!error, 'aria-describedby': error ? id + '-error' : undefined,
    }
    return (
      <div className="auth-field">
        <label htmlFor={id}>{t('roomTypes.' + name)}{!multiline && <span aria-hidden="true"> *</span>}</label>
        <div className="auth-control">
          {multiline ? <textarea {...props} rows={3} />
            : <input {...props} required autoComplete="off" inputMode={name === 'name' ? 'text' : 'numeric'} />}
        </div>
        {error && <p id={id + '-error'} role="alert" className="field-error">{t(error)}</p>}
      </div>
    )
  }

  return (
    <>
      <div className="admin-form-help"><p>{t('roomTypes.required')}</p><LanguageSwitch /></div>
      <form className="auth-form room-type-form" noValidate onSubmit={handleSubmit(submit)}>
        {field('name')}
        <div className="room-type-numbers">{field('capacity')}{field('pricePerNight')}</div>
        {field('amenities')}
        {field('description')}
        {errors.root?.message && <p className="field-error" role="alert">{t(errors.root.message)}</p>}
        <div className="admin-modal-actions">
          <button type="button" className="admin-btn" disabled={isSubmitting} onClick={close}>{t('admin.cancel')}</button>
          <button className="admin-btn primary" type="submit" disabled={isSubmitting}>
            {t(isSubmitting ? 'auth.processing' : type ? 'roomTypes.save' : 'roomTypes.create')}
          </button>
        </div>
      </form>
    </>
  )
}
