import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarDays, ChevronDown, Minus, Plus, UsersRound, X } from 'lucide-react'
import { DayPicker } from 'react-day-picker'
import { enUS, vi } from 'react-day-picker/locale'
import type { Stay } from '../../types/room'
import { isoDate, localDate, MAX_CAPACITY, MAX_NIGHTS, shiftDate } from '../../utils/dates'

type Field = keyof Stay

interface StayFieldsProps {
  stay: Stay
  onChange: (stay: Stay) => void
  invalid?: Field
  errorId?: string
  maxCapacity?: number
}

function GuestPicker({ value, max, onSave }: {
  value: number
  max: number
  onSave: (guests: number) => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(Number.isInteger(value) ? String(value) : '')
  const number = Number(draft)
  const valid = Number.isInteger(number) && number >= 1 && number <= max

  return (
    <div className="guest-picker">
      <div className="stepper">
        <button type="button" className="circle-control" aria-label={t('search.less')}
          disabled={number <= 1} onClick={() => setDraft(String(number - 1))}><Minus size={17} /></button>
        <input
          aria-label={t('search.capacity')} aria-invalid={!valid} type="text" inputMode="numeric"
          value={draft} onChange={(e) => {
            if (/^\d{0,10}$/u.test(e.target.value)) setDraft(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (valid) onSave(number)
            }
          }}
        />
        <button type="button" className="circle-control" aria-label={t('search.more')}
          disabled={number >= max} onClick={() => setDraft(String(number + 1))}><Plus size={17} /></button>
      </div>
      {!valid && <p role="alert" className="field-error">{t(number > max ? 'validation.maxGuests' : 'validation.capacity', { count: max })}</p>}
      <button type="button" className="button button-dark w-full" disabled={!valid} onClick={() => onSave(number)}>
        {t('common.apply')}
      </button>
    </div>
  )
}

export function StayFields({ stay, onChange, invalid, errorId, maxCapacity = MAX_CAPACITY }: StayFieldsProps) {
  const { t, i18n } = useTranslation()
  const [active, setActive] = useState<Field | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fieldRefs = useRef<Partial<Record<Field, HTMLButtonElement>>>({})
  const id = useId()
  const arrival = localDate(stay.arrival)
  const today = localDate(isoDate())!
  const firstDay = arrival && arrival >= today ? arrival : today
  const isEnd = active === 'departure'
  const min = isEnd ? shiftDate(firstDay, 1) : today
  const max = isEnd && arrival ? shiftDate(firstDay, MAX_NIGHTS) : undefined
  const selected = active && active !== 'capacity' ? localDate(stay[active]) : undefined
  const locale = i18n.language === 'en' ? enUS : vi
  const dateFormat = new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-GB' : 'vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
  })

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!active || !dialog) return
    const trigger = fieldRefs.current[active]!
    const place = () => {
      const rect = trigger.getBoundingClientRect()
      const { innerWidth: width, innerHeight: height } = window
      const { offsetWidth: w, offsetHeight: h } = dialog
      const below = rect.bottom + 12
      const above = rect.top - h - 12
      const y = below + h <= height - 12 ? below : above >= 12 ? above : (height - h) / 2
      const x = Math.min(Math.max(12, rect.left), width - w - 12)
      dialog.style.left = `${width < 650 ? (width - w) / 2 : x}px`
      dialog.style.top = `${width < 650 ? (height - h) / 2 : y}px`
    }
    dialog.showModal()
    place()
    const resize = new ResizeObserver(place)
    resize.observe(dialog)
    window.addEventListener('resize', place)
    return () => {
      resize.disconnect()
      window.removeEventListener('resize', place)
      dialog.close()
    }
  }, [active])

  function selectDate(date: Date) {
    const value = isoDate(date)
    if (active === 'arrival') {
      const last = isoDate(shiftDate(date, MAX_NIGHTS))
      const keepEnd = stay.departure > value && stay.departure <= last
      onChange({ ...stay, arrival: value, departure: keepEnd ? stay.departure : '' })
      setActive('departure')
    } else {
      onChange({ ...stay, departure: value })
      setActive(null)
    }
  }

  function fieldValue(field: Field) {
    if (field === 'capacity') return t('common.guests', { count: stay.capacity })
    const date = localDate(stay[field])
    return date ? dateFormat.format(date) : t('search.choose')
  }

  return (
    <>
      {(['arrival', 'departure', 'capacity'] as const).map((field) => {
        const Icon = field === 'capacity' ? UsersRound : CalendarDays
        return (
          <button
            type="button" className="stay-field" key={field} name={field}
            ref={(node) => { if (node) fieldRefs.current[field] = node }}
            aria-expanded={active === field} aria-haspopup="dialog"
            aria-controls={active === field ? id : undefined}
            aria-invalid={invalid === field} aria-describedby={invalid === field ? errorId : undefined}
            onClick={() => setActive(field)}
          >
            <Icon size={24} strokeWidth={1.5} aria-hidden="true" />
            <span className="field-content">
              <span className="field-label">{t(`search.${field}`)}</span>
              <span className="field-value">{fieldValue(field)}</span>
            </span>
            <ChevronDown size={16} strokeWidth={1.6} aria-hidden="true" />
          </button>
        )
      })}
      {active && (
        <dialog
          id={id} className="picker" ref={dialogRef} aria-label={t(`search.${active}`)}
          onCancel={(event) => { event.preventDefault(); setActive(null) }}
          onClick={(event) => { if (event.target === event.currentTarget) setActive(null) }}
        >
          <div className="picker-inner">
            <div className="picker-heading">
              <h3>{t(`search.${active}`)}</h3>
              <button type="button" className="icon-button" aria-label={t('common.close')} onClick={() => setActive(null)}>
                <X size={19} />
              </button>
            </div>
            {active === 'capacity' ? (
              <GuestPicker value={stay.capacity} max={maxCapacity}
                onSave={(capacity) => { onChange({ ...stay, capacity }); setActive(null) }} />
            ) : (
              <>
                <DayPicker
                  key={active} mode="single" required autoFocus locale={locale} weekStartsOn={1}
                  selected={selected} onSelect={selectDate}
                  defaultMonth={selected && selected >= min && (!max || selected <= max) ? selected : min}
                  startMonth={min} endMonth={max}
                  disabled={max ? [{ before: min }, { after: max }] : { before: min }}
                  labels={{
                    labelNext: () => t('search.nextMonth'),
                    labelPrevious: () => t('search.prevMonth'),
                    labelNav: () => t('search.months'),
                    labelDayButton: (date) => date.toLocaleDateString(locale.code, { dateStyle: 'full' }),
                  }}
                />
                {(stay.arrival || stay.departure) && (
                  <button type="button" className="text-action clear-dates"
                    onClick={() => { onChange({ ...stay, arrival: '', departure: '' }); setActive(null) }}>
                    {t('search.clearDates')}
                  </button>
                )}
              </>
            )}
          </div>
        </dialog>
      )}
    </>
  )
}
