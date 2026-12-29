import { useState } from 'react'
import { Checkbox, Input, Modal, Select } from 'antd'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../../stores/authStore'
import { account, banks, saveRefund, useRefunds, type Notice } from '../../services/booking/refunds'
import { formatVnd } from '../../utils/format'

const options = Object.entries(banks).map(([value,label]) => ({value,label})).sort((a,b) => a.label.localeCompare(b.label))

function RefundForm({ item, close, refresh }: { item: Notice; close: () => void; refresh: () => void }) {
  const { t, i18n } = useTranslation()
  const generation = useAuthStore(s => s.generation)
  const [bank,setBank] = useState<string>()
  const [number,setNumber] = useState('')
  const [holder,setHolder] = useState('')
  const [confirmed,setConfirmed] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState(false)
  const details = account.safeParse({bank,number,holder})
  async function submit() {
    if (!details.success || !confirmed || busy) return
    setBusy(true)
    try {
      await saveRefund(item,details.data,generation)
      close()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
      refresh()
    }
  }
  return <Modal open centered title={t('refund.title')} onCancel={() => { if (!busy) close() }}
    cancelText={t('common.close')} okText={t('refund.send')} confirmLoading={busy}
    okButtonProps={{ disabled: !details.success || !confirmed }} onOk={submit}>
    <div className="refund-form">
      <strong>#{item.bookingId.slice(0,8).toUpperCase()} · {formatVnd(item.amount,i18n.language)}</strong>
      <p>{t('refund.help')}</p>
      <label>{t('refund.bank')}
        <Select aria-label={t('refund.bank')} showSearch={{optionFilterProp:'label'}} options={options}
          value={bank} disabled={busy} onChange={v => { setBank(v); setConfirmed(false) }} />
      </label>
      <label>{t('refund.number')}
        <Input inputMode="numeric" autoComplete="off" value={number} maxLength={19} disabled={busy}
          onChange={e => { setNumber(e.target.value.trim()); setConfirmed(false) }} />
      </label>
      <label>{t('refund.holder')}
        <Input autoComplete="off" value={holder} maxLength={80} disabled={busy}
          onChange={e => { setHolder(e.target.value); setConfirmed(false) }} />
      </label>
      <Checkbox checked={confirmed} disabled={busy || !details.success}
        onChange={e => setConfirmed(e.target.checked)}>{t('refund.confirm')}</Checkbox>
      {error && <p role="alert">{t('refund.error')}</p>}
    </div>
  </Modal>
}

export function RefundPanel({ id }: { id: string }) {
  const { t } = useTranslation()
  const { data, refetch } = useRefunds()
  const [open,setOpen] = useState(false)
  const item = data?.find(v => v.bookingId === id)
  if (!item) return <p className="stay-note">{t('booking.manualRefund')}</p>
  return <aside className="refund-panel">
    <span role="status">{t('refund.' + item.status)} {item.suffix && '•••• ' + item.suffix}</span>
    {(item.status === 'missing' || item.status === 'ready') && <>
      <button className="text-action" onClick={() => setOpen(true)}>
        {t(item.status === 'missing' ? 'refund.title' : 'refund.edit')}
      </button>
      {open && <RefundForm key={item.revision} item={item} close={() => setOpen(false)} refresh={() => void refetch()} />}
    </>}
  </aside>
}
