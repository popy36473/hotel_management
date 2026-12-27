import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Input, Modal } from 'antd'
import axios from 'axios'
import { useTranslation } from 'react-i18next'
import { invoiceService, type InvoiceAction, type InvoiceRow } from '../../../services/admin/invoiceService'
import { ResubmitRequired } from '../../../services/auth/session'
import { useAuthStore } from '../../../stores/authStore'
import { Quantity, ServicePicker } from './ChargeControls'
import { Money, RoomNumber } from './InvoiceFields'

interface Props {
  kind: InvoiceAction['kind']
  row: InvoiceRow
  close: () => void
  saved: () => void
}

export function InvoiceActionModal({ kind, row, close, saved }: Props) {
  const { t } = useTranslation()
  const generation = useAuthStore(s => s.generation)
  const queries = useQueryClient()
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [submitted, setSubmitted] = useState(false)
  const [key] = useState(() => crypto.randomUUID())
  const lock = useRef(false)
  const charge = kind === 'charge'
  const validLabel = label.trim().length > 0 && label.length <= 120
  const validAmount = /^\d+$/u.test(amount) && Number(amount) >= 1 && Number(amount) <= 100_000_000
  const existing = validAmount ? row.bill?.items.find(item =>
    item.label === label.trim() && item.unit_price === BigInt(amount)) : undefined
  const already = existing?.quantity ?? 0
  const limit = already + quantity > 999
  const mutation = useMutation({
    mutationFn: (action: InvoiceAction) => invoiceService.submit(row.booking.id, action, generation, key),
    networkMode: 'always', retry: false, gcTime: 0,
    onSettled: async () => {
      if (useAuthStore.getState().generation !== generation) return
      await Promise.all(['admin-analytics', 'admin-invoice', 'admin-bills', 'admin-stays', 'bookings', 'booking', 'room-board', 'admin-rooms'].map(key =>
        queries.invalidateQueries({ queryKey: [key, generation] })))
      if (kind === 'check-out') {
        await Promise.all(['rooms', 'availability'].map(key => queries.invalidateQueries({ queryKey: [key] })))
      }
    },
  })
  const { isPending, error } = mutation
  const unknown = error && !(error instanceof ResubmitRequired)
    && (!axios.isAxiosError(error) || !error.response || error.response.status >= 500)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current || unknown) return
    setSubmitted(true)
    if (charge && (!validLabel || !validAmount || limit)) return
    lock.current = true
    mutation.mutate(charge ? { kind, label: label.trim(), amount: Number(amount), quantity } : { kind }, {
      onSuccess: saved,
      onError: () => { lock.current = false },
    })
  }

  return <Modal open centered title={t('billing.actions.' + kind)} footer={null} className="admin-modal" width={charge ? 610 : 520}
    closable={!isPending} keyboard={!isPending} mask={{ closable: false }} onCancel={close}>
    <form className="bill-form" onSubmit={submit} noValidate>
      <p>{t('inventory.roomNumber')} <strong><RoomNumber id={row.booking.room_id} /></strong> · {row.booking.id}</p>
      {charge ? <>
        <ServicePicker disabled={isPending} label={label} items={row.bill?.items ?? []}
          select={(name, price) => { setLabel(name); setAmount(price); setQuantity(1); setSubmitted(false) }} />
        <label>{t('billing.label')}
          <Input autoFocus name="label" maxLength={120} value={label} disabled={isPending}
            aria-invalid={submitted && !validLabel} onChange={e => setLabel(e.target.value)} />
          {submitted && !validLabel && <span role="alert">{t('billing.badLabel')}</span>}
        </label>
        <div className="charge-inputs">
          <label>{t('billing.service.unitPrice')}
            <Input name="amount" inputMode="numeric" value={amount} disabled={isPending} maxLength={12}
              aria-invalid={submitted && !validAmount} onChange={e => setAmount(e.target.value)} />
            {submitted && !validAmount && <span role="alert">{t('billing.badAmount')}</span>}
          </label>
          <div><span>{t('billing.service.quantity')}</span>
            <Quantity value={quantity} minimum={1} maximum={999 - already} label={label.trim() || t('billing.label')}
              onChange={setQuantity} disabled={isPending} />
          </div>
        </div>
        {!!already && <p>{t('billing.service.existing', { n: already })} · {t('billing.service.added', { n: already + quantity })}</p>}
        {limit && <p role="alert">{t('billing.service.limit')}</p>}
        <p className="charge-preview">{t('billing.addConfirm')} <strong>
          <Money value={validAmount ? BigInt(amount) * BigInt(quantity) : null} />
        </strong></p>
      </> : <>
        <p>{t(kind === 'check-in' ? 'billing.checkInPrompt' : 'billing.checkOutPrompt')}</p>
        <p>{t('billing.due')} <strong><Money value={row.bill?.balance_due} /></strong></p>
      </>}
      {error && <p role="alert">{t(unknown ? 'billing.uncertain' : error instanceof ResubmitRequired
        ? 'auth.resubmit' : 'billing.rejected')}</p>}
      <div className="admin-modal-actions">
        <button type="button" className="admin-btn" disabled={isPending} onClick={close}>{t('admin.cancel')}</button>
        <button type="submit" className="admin-btn primary" disabled={isPending || !!unknown || limit}>
          {t(isPending ? 'auth.processing' : 'billing.confirm.' + kind)}
        </button>
      </div>
    </form>
  </Modal>
}
