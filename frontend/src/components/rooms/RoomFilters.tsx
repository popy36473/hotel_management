import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { SlidersHorizontal } from 'lucide-react'
import { useRoomTypes } from '../../hooks/useRooms'
import type { RoomFilters as Filters, Stay } from '../../types/room'
import { QueryError } from '../common/QueryState'

export function RoomFilters({ onReset }: { onReset: () => void }) {
  const { t } = useTranslation()
  const { data: types, error, isFetching, refetch } = useRoomTypes()
  const id = useId()
  const { control, register, formState: { errors } } = useFormContext<Stay & Filters>()
  const roomType = useWatch({ control, name: 'roomType' })
  const message = errors.roomNumber?.message ?? errors.roomType?.message ?? errors.minPrice?.message ?? errors.maxPrice?.message
  return (
    <div className="filter-block">
      <div role="group" className="filter-form" aria-label={t('filters.title')}>
        <label>
          <span>{t('filters.number')}</span>
          <input {...register('roomNumber')} type="search" maxLength={20}
            placeholder={t('filters.enterNumber')} aria-invalid={!!errors.roomNumber}
            aria-describedby={errors.roomNumber ? id : undefined} />
        </label>
        <label>
          <span>{t('filters.type')}</span>
          <select {...register('roomType')} value={roomType} aria-invalid={!!errors.roomType}
            aria-describedby={errors.roomType ? id : undefined}>
            <option value="">{isFetching ? t('common.loading') : t('filters.all')}</option>
            {roomType && !types?.some(({ name }) => name === roomType) && (
              <option value={roomType}>{roomType}</option>
            )}
            {types?.map(({ id, name }) => <option key={id} value={name}>{name}</option>)}
          </select>
        </label>
        {(['minPrice', 'maxPrice'] as const).map((key) => (
          <label key={key}>
            <span>{t(`filters.${key}`)}</span>
            <input {...register(key)} type="text" inputMode="numeric" maxLength={16}
              placeholder={t('filters.unlimited')} aria-invalid={!!errors[key]}
              aria-describedby={errors[key] ? id : undefined} />
          </label>
        ))}
        <div className="filter-actions">
          <button className="button button-outline-dark" type="submit">
            <SlidersHorizontal size={16} />{t('filters.apply')}
          </button>
          <button type="button" className="text-action" onClick={onReset}>{t('filters.clear')}</button>
        </div>
      </div>
      {message && <p id={id} role="alert" className="field-error">{t(message)}</p>}
      {error && !isFetching && <QueryError error={error} retry={refetch} compact />}
    </div>
  )
}
