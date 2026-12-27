import { useState, type FormEvent } from 'react'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { presets, validPeriod, type Period, type Preset } from '../../../utils/analyticsDates'

interface Props {
  value: Preset
  today: string
  period: Period
  apply: (preset: Preset, dates: Period) => void
}

export function DateFilter({ value, today, period, apply }: Props) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(period)
  const valid = validPeriod(draft, today)
  function choose(preset: Preset) {
    setEditing(preset === 'custom')
    if (preset === 'custom') setDraft(period)
    else apply(preset, period)
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (valid) { apply('custom', draft); setEditing(false) }
  }
  return <div className="ins-period">
    <label>
      <CalendarDays size={16} />
      <select aria-label={t('insights.period')} value={editing ? 'custom' : value}
        onChange={e => choose(e.target.value as Preset)}>
        {presets.map(key => <option key={key} value={key}>{t('insights.preset.' + key)}</option>)}
      </select>
      <ChevronDown size={15} />
    </label>
    {!editing && value === 'custom' && <button type="button" className="ins-edit" onClick={() => choose('custom')}>
      {t('insights.edit')}
    </button>}
    {editing && <form onSubmit={submit} className="ins-calendar" noValidate onKeyDown={event => {
      if (event.key === 'Escape') setEditing(false)
    }}>
      <div>
        {(['from', 'to'] as const).map(key => <label key={key}>
          {t('insights.' + key)}
          <input type="date" value={draft[key]} max={today} required
            onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
        </label>)}
      </div>
      {!valid && <span role="alert">{t('insights.invalid')}</span>}
      <footer>
        <button type="button" className="admin-btn" onClick={() => setEditing(false)}>{t('admin.cancel')}</button>
        <button className="admin-btn primary" disabled={!valid}>{t('common.apply')}</button>
      </footer>
    </form>}
  </div>
}
