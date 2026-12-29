import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Input, Modal } from 'antd'
import { useTranslation } from 'react-i18next'
import { bookingService, type Booking } from '../../services/booking/bookingService'
import { useAuthStore } from '../../stores/authStore'
import '../../styles/cancellation.css'

export function CancelBooking({ item, staff = false }: { item: Booking; staff?: boolean }) {
  const { t, i18n } = useTranslation()
  const cache = useQueryClient()
  const generation = useAuthStore(s => s.generation)
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const lock = useRef(false)

  if (item.state === 'CANCELLED' && item.cancellationReason) return <div className="stay-cancelled">
    <b>{t('cancellation.reason')}</b> · {item.cancellationReason}
    {item.cancelledAt && <time dateTime={item.cancelledAt}> · {new Date(item.cancelledAt).toLocaleString(i18n.language)}</time>}
  </div>
  if (item.state !== 'CONFIRMED' && item.state !== 'PENDING') return null

  async function cancel() {
    if (lock.current || !reason.trim()) return
    lock.current = true
    setSaving(true)
    setFailed(false)
    try {
      await bookingService.cancel(item, reason.trim(), generation)
      setOpen(false)
    } catch {
      setFailed(true)
    } finally {
      for (const key of ['admin-invoice','admin-stays','admin-bills','admin-analytics','booking','bookings',
        'my-invoice','refunds','reconciliation','deposit','availability']) {
        void cache.invalidateQueries({ queryKey: [key, generation] })
      }
      lock.current = false
      setSaving(false)
    }
  }
  return <>
    <button type="button" className={staff ? 'admin-btn cancel-stay' : 'cancel-stay guest-cancel'}
      onClick={() => { setOpen(true); setFailed(false) }}>{t('cancellation.title')}</button>
    <Modal open={open} centered title={t('cancellation.title') + ' · #' + item.id.slice(0, 8).toUpperCase()}
      confirmLoading={saving} closable={!saving} onCancel={() => { if (!lock.current) setOpen(false) }}
      okButtonProps={{ danger: true, disabled: !reason.trim() }}
      cancelButtonProps={{ disabled: saving }} onOk={cancel}
      cancelText={t('cancellation.keep')} okText={t('cancellation.confirm')}>
      <p>{t('cancellation.warning')}</p>
      <label className="cancel-field">{t('cancellation.reason')}
        <Input.TextArea rows={3} maxLength={240} disabled={saving} value={reason}
          placeholder={t('cancellation.hint')} onChange={e => setReason(e.target.value)} />
      </label>
      {failed && <p className="cancel-failure" role="alert">{t('cancellation.failed')}</p>}
    </Modal>
  </>
}
