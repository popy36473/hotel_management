import { useState } from 'react'
import { Modal } from 'antd'
import { BedSingle, Coffee, CupSoda, GlassWater, Minus, Plus, Shirt, Trash2, Utensils } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Charge } from '../../../services/booking/invoice'
import { formatVnd } from '../../../utils/format'

const suggestions = [
  { name: 'water', price: 10000, icon: GlassWater },
  { name: 'soda', price: 20000, icon: CupSoda },
  { name: 'coffee', price: 30000, icon: Coffee },
  { name: 'breakfast', price: 80000, icon: Utensils },
  { name: 'laundry', price: 50000, icon: Shirt },
  { name: 'bed', price: 200000, icon: BedSingle },
]

interface PickerProps {
  items: Charge[]
  disabled: boolean
  label: string
  select: (label: string, amount: string) => void
}

export function ServicePicker({ items, disabled, label, select }: PickerProps) {
  const { t, i18n } = useTranslation()
  return <section className="charge-picker">
    <h3>{t('billing.service.shortcuts')}</h3>
    <div className="charge-options">
      {suggestions.map(({ name, price, icon: Icon }) => {
        const service = t('billing.service.' + name)
        const existing = items.find(item => item.label === service && item.unit_price != null)
        const amount = existing?.unit_price ?? BigInt(price)
        return <button key={name} type="button" disabled={disabled} aria-pressed={label === service}
          onClick={() => select(service, amount.toString())}>
          <Icon size={18} aria-hidden="true" />
          <span>{service}<small>{formatVnd(amount, i18n.language)}</small></span>
        </button>
      })}
    </div>
    <p>{t('billing.service.suggested')}</p>
  </section>
}

interface QuantityProps {
  value: number
  label: string
  disabled: boolean
  minimum: 0 | 1
  maximum?: number
  onChange: (quantity: number) => void
  preventDecrease?: boolean
}

export function Quantity({ value, label, disabled, minimum, maximum = 999, onChange, preventDecrease }: QuantityProps) {
  const { t } = useTranslation()
  return <span className="charge-stepper" role="group" aria-label={t('billing.service.quantity') + ' · ' + label}>
    <button type="button" aria-label={t('billing.service.decrease', { label })}
      disabled={disabled || value <= minimum || preventDecrease}
      onClick={() => onChange(value - 1)}><Minus size={15} /></button>
    <strong aria-live="polite">{value}</strong>
    <button type="button" aria-label={t('billing.service.increase', { label })}
      disabled={disabled || value >= maximum} onClick={() => onChange(value + 1)}><Plus size={15} /></button>
  </span>
}

interface ChargeEditorProps {
  item: Charge
  due?: bigint | null
  busy: boolean
  change: (quantity: number) => void
}

export function ChargeEditor({ item, due, busy, change }: ChargeEditorProps) {
  const { t, i18n } = useTranslation()
  const [confirming, setConfirming] = useState(false)
  const { label, quantity, unit_price: price, amount } = item
  if (quantity == null || price == null) return <>{quantity ?? 1}</>
  const canRemove = due != null && due >= amount
  const hint = due == null ? 'billing.service.unknownBalance' : 'billing.service.quantityHint'
  function confirmRemoval() {
    if (busy || !canRemove) return
    setConfirming(false)
    change(0)
  }
  return <>
    <div className="charge-editor">
      <Quantity value={quantity} label={label} disabled={busy} minimum={0}
        preventDecrease={due == null || due < price}
        onChange={n => n === 0 ? setConfirming(true) : change(n)} />
      <button type="button" className="charge-remove" disabled={busy || !canRemove}
        aria-label={t('billing.service.removeLabel', { label })} onClick={() => setConfirming(true)}>
        <Trash2 size={15} aria-hidden="true" />{t('billing.service.delete')}
      </button>
    </div>
    {!canRemove && <small className="charge-locked">{t(hint)}</small>}
    {confirming && <Modal open centered title={t('billing.service.remove', { label })} width={420}
      className="charge-remove-dialog" cancelText={t('admin.cancel')}
      okText={t('billing.service.removeConfirm')} okButtonProps={{ danger: true, disabled: busy || !canRemove }}
      onCancel={() => setConfirming(false)} onOk={confirmRemoval}>
      <p>{t('billing.service.removeSummary', {
        quantity, price: formatVnd(price, i18n.language), amount: formatVnd(amount, i18n.language),
      })}</p>
      {!canRemove && <p role="alert">{t(hint)}</p>}
    </Modal>}
  </>
}
