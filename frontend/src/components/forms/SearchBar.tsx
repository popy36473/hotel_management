import { useId, useRef, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Search } from 'lucide-react'
import type { RoomFilters as Filters, Stay } from '../../types/room'
import { emptyFilters } from '../../utils/roomSearch'
import { searchFormSchema } from '../../utils/searchFormSchema'
import { RoomFilters } from '../rooms/RoomFilters'
import { StayFields } from './StayFields'

interface SearchBarProps {
  initial: Stay
  onSearch: (criteria: Stay & Filters) => void
  filters?: Filters
}

const stayFields = ['arrival', 'departure', 'capacity'] as const

export function SearchBar({ initial, onSearch, filters }: SearchBarProps) {
  const { t } = useTranslation()
  const errorId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const { roomType, roomNumber, minPrice, maxPrice } = filters ?? emptyFilters
  const form = useForm<Stay & Filters>({
    defaultValues: { ...initial, roomType, roomNumber, minPrice, maxPrice },
    resolver: zodResolver(searchFormSchema(Boolean(filters))),
  })
  const { control, handleSubmit, setValue, reset, trigger, formState: { errors, isSubmitted } } = form
  const [arrival, departure, capacity] = useWatch({ control, name: stayFields })
  const invalid = stayFields.find((key) => errors[key])
  function submit(event?: FormEvent<HTMLFormElement>) {
    return handleSubmit(onSearch, (issues) => {
      // The date and guest controls are buttons, so RHF cannot focus them via register().
      const field = stayFields.find((key) => issues[key])
      if (field) formRef.current?.querySelector<HTMLButtonElement>(`button[name="${field}"]`)?.focus()
    })(event)
  }

  function update(stay: Stay) {
    setValue('arrival', stay.arrival)
    setValue('departure', stay.departure)
    setValue('capacity', stay.capacity)
    if (isSubmitted) void trigger()
  }

  function clearFilters() {
    reset({ ...emptyFilters, arrival, departure, capacity })
    void submit()
  }

  return (
    <FormProvider {...form}>
      <form ref={formRef} id="search" aria-label={t('search.submit')} onSubmit={submit} noValidate>
        <div className="search-bar">
          <div className="search-row">
            <StayFields stay={{ arrival, departure, capacity }} onChange={update} invalid={invalid} errorId={errorId} />
            <button type="submit" className="button button-dark search-submit">
              <Search size={20} strokeWidth={1.7} aria-hidden="true" />{t('search.submit')}
            </button>
          </div>
          {invalid && (
            <p id={errorId} role="alert" className="field-error">{t(errors[invalid]?.message ?? 'validation.arrival')}</p>
          )}
        </div>
        {filters && <RoomFilters onReset={clearFilters} />}
      </form>
    </FormProvider>
  )
}
