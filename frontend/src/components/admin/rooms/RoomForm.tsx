import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useAuthSubmit } from '../../../hooks/useAuthSubmit'
import { roomStatusSchema, type Room, type RoomType } from '../../../types/room'
import { roomDescription, roomForm, type RoomFormValues } from '../../../utils/adminRoom'
import { formatVnd } from '../../../utils/format'
import { LanguageSwitch } from '../../common/LanguageSwitch'

interface Props {
  room?: Room
  types: RoomType[]
  saved?: Room
  close: () => void
  save: (input: RoomFormValues) => Promise<void>
}

export function RoomForm({ room, types, saved, close, save }: Props) {
  const { t, i18n } = useTranslation()
  const { control, register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(roomForm),
    defaultValues: {
      roomNumber: room?.roomNumber ?? '',
      floor: room?.floor.toString() ?? '',
      roomType: room?.roomType ?? '',
      description: room ? roomDescription(room, types) ?? '' : '',
      status: room?.status ?? 'ACTIVE',
    },
  })
  const selected = useWatch({ control, name: 'roomType' })
  const type = types.find((item) => item.name === selected)
  const submit = useAuthSubmit('room', setError, save)

  function field(name: keyof RoomFormValues, label: string) {
    const id = 'inventory-' + name
    const error = errors[name]?.message
    const props = {
      ...register(name), id, required: name !== 'description', disabled: isSubmitting || (!!saved && name !== 'status'),
      'aria-invalid': !!error, 'aria-describedby': error ? id + '-error' : undefined,
    }
    return (
      <div className="auth-field">
        <label htmlFor={id}>{t(label)}{props.required && <span aria-hidden="true"> *</span>}</label>
        <div className="auth-control">
          {name === 'roomType' ? (
            <select {...props}>
              <option value="">{t('inventory.chooseType')}</option>
              {types.map(({ id, name }) => <option key={id} value={name}>{name}</option>)}
            </select>
          ) : name === 'status' ? (
            <select {...props}>
              {roomStatusSchema.options.map((value) => <option key={value} value={value}>{t('inventory.' + value)}</option>)}
            </select>
          ) : name === 'description' ? (
            <textarea {...props} rows={3} placeholder={type?.description ?? ''} />
          ) : <input {...props} autoComplete="off" inputMode={name === 'floor' ? 'numeric' : 'text'} />}
        </div>
        {error && <p id={id + '-error'} role="alert" className="field-error">{t(error)}</p>}
      </div>
    )
  }

  return (
    <>
      <div className="admin-form-help"><p>{t('roomTypes.required')}</p><LanguageSwitch /></div>
      <form className="auth-form inventory-form" noValidate onSubmit={handleSubmit(submit)}>
        <div className="inventory-fields">
          {field('roomNumber', 'inventory.roomNumber')}
          {field('floor', 'inventory.floor')}
          {field('roomType', 'inventory.type')}
          {field('status', 'inventory.status')}
        </div>
        {type && <p className="inventory-rate">
          {t('common.guests', { count: type.capacity })} · {formatVnd(type.pricePerNight, i18n.language)} {t('room.perNight')}
        </p>}
        <div>
          {field('description', 'roomTypes.description')}
          <p className="inventory-hint">{t('inventory.descriptionHint')}</p>
        </div>
        {saved && !isSubmitting && <p role="status">{t('inventory.partial', { number: saved.roomNumber })}</p>}
        {errors.root?.message && <p className="field-error" role="alert">{t(errors.root.message)}</p>}
        <div className="admin-modal-actions">
          <button type="button" className="admin-btn" disabled={isSubmitting} onClick={close}>
            {t(saved ? 'common.close' : 'admin.cancel')}
          </button>
          <button className="admin-btn primary" type="submit" disabled={isSubmitting}>
            {t(isSubmitting ? 'auth.processing' : saved ? 'inventory.saveStatus' : room ? 'roomTypes.save' : 'inventory.create')}
          </button>
        </div>
      </form>
    </>
  )
}
