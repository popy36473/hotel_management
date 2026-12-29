import { useId, useState } from 'react'
import { Checkbox, Input, Modal } from 'antd'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../../stores/authStore'
import { account, banks, saveRefund, useRefunds, type Notice } from '../../services/booking/refunds'
import { formatVnd } from '../../utils/format'

const options = Object.entries(banks).map(([value,label]) => ({value,label})).sort((a,b) => a.label.localeCompare(b.label))

function RefundForm({ item, close, refresh, inline }: { item: Notice; close: () => void; refresh: () => void; inline?: boolean }) {
  const { t, i18n } = useTranslation()
  const generation = useAuthStore(s => s.generation)
  const bankList = useId()
  const [bankName,setBankName] = useState('')
  const bank = options.find(v => v.label.toLowerCase() === bankName.trim().toLowerCase())?.value
  const [number,setNumber] = useState('')
  const [holder,setHolder] = useState('')
  const [confirmed,setConfirmed] = useState(false)
  const [busy,setBusy] = useState(false)
  const [sent,setSent] = useState(false)
  const [error,setError] = useState(false)
  const details = account.safeParse({bank,number,holder})
  async function submit() {
    if (!details.success || !confirmed || busy || sent) return
    setBusy(true)
    try {
      await saveRefund(item,details.data,generation)
      setSent(true)
      close()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
      refresh()
    }
  }
  if (sent) return <p role="status">{t('refund.ready')}</p>
  const fields = <div className="refund-form">
      {!inline && <strong>#{item.bookingId.slice(0,8).toUpperCase()} · {formatVnd(item.amount,i18n.language)}</strong>}
      <p>{t('refund.help')}</p>
      <label>{t('refund.bank')}
        <Input list={bankList} autoComplete="off" placeholder={t('refund.search')}
          value={bankName} disabled={busy} onChange={e => { setBankName(e.target.value); setConfirmed(false) }} />
      </label>
      <datalist id={bankList}>
        {options.map(v => <option key={v.value} value={v.label} />)}
      </datalist>
      {bankName && !bank && <p role="alert">{t('refund.invalidBank')}</p>}
      <label>{t('refund.number')}
        <Input inputMode="numeric" autoComplete="off" value={number} maxLength={19} disabled={busy}
          onChange={e => { setNumber(e.target.value.trim()); setConfirmed(false) }} />
      </label>
      <label>{t('refund.holder')}
        <Input autoComplete="off" value={holder} maxLength={80} disabled={busy}
          onChange={e => { setHolder(e.target.value); setConfirmed(false) }} />
      </label>
      {number && !/^\d{4,19}$/u.test(number) && <p role="alert">{t('refund.invalidNumber')}</p>}
      {holder && !account.shape.holder.safeParse(holder).success && <p role="alert">{t('refund.invalidHolder')}</p>}
      <Checkbox checked={confirmed} disabled={busy || !details.success}
        onChange={e => setConfirmed(e.target.checked)}>{t('refund.confirm')}</Checkbox>
      {error && <p role="alert">{t('refund.error')}</p>}
    </div>
  const disabled = !details.success || !confirmed || busy
  if (inline) return <>
    {fields}
    <button className="button button-dark" disabled={disabled} onClick={submit}>
      {t(busy ? 'common.loading' : 'refund.send')}
    </button>
  </>
  return <Modal open centered title={t('refund.title')} onCancel={() => { if (!busy) close() }}
    cancelText={t('common.close')} okText={t('refund.send')} confirmLoading={busy}
    okButtonProps={{ disabled }} onOk={submit}>{fields}</Modal>
}

export function RefundList() {
  const { t, i18n } = useTranslation()
  const { data, isError, refetch, isFetching } = useRefunds()
  const [editing,setEditing] = useState('')
  const refresh = () => void refetch()
  if (!data && !isError) return <p role="status">{t('common.loading')}</p>
  if (isError || !data?.length) return <div className="refund-panel">
    <p role={isError ? 'alert' : 'status'}>{t(isError ? 'refund.loadError' : 'refund.empty')}</p>
    <button className="text-action" disabled={isFetching} onClick={refresh}>{t('admin.refresh')}</button>
  </div>
  return <div className="booking-list">{data.map(item => {
    const edit = item.status === 'ready' && editing === item.bookingId
    return <section className="stay-card refund-card" key={item.bookingId}>
      <Link className="text-action" to={'/bookings/' + item.bookingId}>
        {t('billing.bookingId')} #{item.bookingId.slice(0,8).toUpperCase()} · {formatVnd(item.amount,i18n.language)}
      </Link>
      <h2 role="status">{t('refund.' + item.status)} {item.suffix && '•••• ' + item.suffix}</h2>
      {item.status === 'ready' && <button className="text-action" onClick={() => setEditing(edit ? '' : item.bookingId)}>
        {t(edit ? 'common.close' : 'refund.edit')}
      </button>}
      {(item.status === 'missing' || edit) && <RefundForm key={item.revision} inline item={item}
        close={() => setEditing('')} refresh={refresh} />}
    </section>
  })}</div>
}

export function RefundPanel({ id }: { id: string }) {
  const { t } = useTranslation()
  const { data, refetch, isError, isPending } = useRefunds()
  const [open,setOpen] = useState(false)
  const item = data?.find(v => v.bookingId === id)
  if (isPending) return <p role="status">{t('common.loading')}</p>
  if (isError || !item) return <aside className="refund-panel">
    <p role={isError ? 'alert' : 'status'}>{t(isError ? 'refund.loadError' : 'booking.manualRefund')}</p>
    <Link className="text-action" to="/bookings/refunds">{t('refund.page')}</Link>
    <button className="text-action" onClick={() => void refetch()}>{t('admin.refresh')}</button>
  </aside>
  return <aside className="refund-panel">
    <span role="status">{t('refund.' + item.status)} {item.suffix && '•••• ' + item.suffix}</span>
    {(item.status === 'missing' || item.status === 'ready') && <>
      <button className="button button-dark" onClick={() => setOpen(true)}>
        {t(item.status === 'missing' ? 'refund.title' : 'refund.edit')}
      </button>
      {open && <RefundForm key={item.revision} item={item} close={() => setOpen(false)} refresh={() => void refetch()} />}
    </>}
  </aside>
}
