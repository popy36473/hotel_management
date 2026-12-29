import { useTranslation } from 'react-i18next'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Input, Modal, QRCode, Segmented, Spin } from 'antd'
import axios from 'axios'
import type { Invoice } from '../../../services/admin/invoiceService'
import { changeDue, settlement } from '../../../services/admin/settlement'
import { ResubmitRequired } from '../../../services/auth/session'
import { useAuthStore } from '../../../stores/authStore'
import { Money } from './InvoiceFields'

const date = (time: string | number, locale: string) => new Date(time).toLocaleString(locale, { timeZone: 'Asia/Ho_Chi_Minh' })
type Props = { bill: Invoice; active: boolean }
type CashReview = { tendered: bigint; expected: bigint; change: bigint }
type Action = 'payos' | 'status' | CashReview

function paymentError(error: unknown) {
  if (axios.isAxiosError(error) && error.response?.status === 422) {
    return 'settlement.rejected'
  }
  if (error instanceof ResubmitRequired) return 'settlement.session'
  if (axios.isAxiosError(error) && error.response?.status === 409) {
    return 'settlement.conflict'
  }
  return 'settlement.uncertain'
}

export function Settlement({ bill, active, openDebt }: Props & { openDebt?: boolean }) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<'pay' | 'history' | undefined>(
    openDebt && active && bill.state === 'BALANCE_DUE' ? 'pay' : undefined)
  return <>
    <button className="admin-btn" onClick={() => setMode('history')}>{t('settlement.history')}</button>
    {active && bill.deposit_status === 'PAID' && !!bill.balance_due && !bill.reviewing &&
      <button className="admin-btn primary" onClick={() => setMode('pay')}>{bill.state === 'BALANCE_DUE' ? t('debt.collect') : t('settlement.pay')}</button>}
    {mode && <Dialog bill={bill} active={mode === 'pay' && (active || bill.state === 'SETTLED')} close={() => setMode(undefined)} />}
  </>
}

function Dialog({ bill, active, close }: Props & { close: () => void }) {
  const { t, i18n } = useTranslation()
  const id = bill.booking_id
  const generation = useAuthStore(s => s.generation)
  const api = settlement(id, generation)
  const cache = useQueryClient()
  const [method, setMethod] = useState('cash')
  const [input, setInput] = useState('')
  const [cashKey] = useState(() => crypto.randomUUID())
  const [review, setReview] = useState<CashReview>()
  const [qrReview, setQrReview] = useState<bigint>()
  const submitting = useRef(false)
  const [expired, setExpired] = useState(false)
  const queryKey = ['settlement', generation, id]
  const query = useQuery({
    queryKey, gcTime: 0, retry: false, refetchOnWindowFocus: false,
    queryFn: ({ signal }) => api.read(active && !!cache.getQueryData<Awaited<ReturnType<typeof api.read>>>(queryKey)?.pending, signal),
    refetchInterval: q => active && !expired && !q.state.error && q.state.data?.pending && !q.state.data.review ? 12000 : false,
  })
  const data = query.data
  const pending = data?.pending
  const due = data?.due
  const change = changeDue(input, due)
  const mutation = useMutation({
    retry: false, gcTime: 0, networkMode: 'always',
    mutationFn: async (action: Action) => {
      await cache.cancelQueries({ queryKey })
      if (action === 'status') return api.read(true)
      if (action === 'payos') return api.post(action, crypto.randomUUID())
      // Submit exactly the amounts shown in the confirmation, even after an async refresh.
      return api.post('cash', cashKey, { tendered: Number(action.tendered), expected: Number(action.expected) })
    },
    onSuccess: result => { cache.setQueryData(queryKey, result) },
    onError: () => { void query.refetch() },
    onSettled: () => {
      submitting.current = false
      setReview(undefined)
    },
  })
  const busy = mutation.isPending
  const expires = pending?.expiresAt
  useEffect(() => {
    if (!expires || !active) return
    const timer = setTimeout(() => setExpired(true), Math.min(2147483647, Math.max(0, expires * 1000 - Date.now())))
    return () => clearTimeout(timer)
  }, [expires, active])
  useEffect(() => {
    if (!data) return
    for (const group of ['admin-invoice','admin-bills','admin-analytics','reconciliation']) {
      void cache.invalidateQueries({ queryKey: [group, generation] })
    }
  }, [data, generation, cache])
  // Keep the confirmation inside the current dialog. A floating prompt can
  // be positioned outside the visible area of the scrollable modal.
  if (review && active && !query.isError && !data?.review && !pending && !data?.frozen && due === review.expected) {
    const back = () => { if (!submitting.current) setReview(undefined) }
    function confirmCash() {
      if (!review || submitting.current || busy || query.isFetching) return
      submitting.current = true
      mutation.mutate(review)
    }
    return <Modal open centered title={t('settlement.cashConfirm')} footer={null} onCancel={back}
      closable={!busy} keyboard={!busy} mask={{ closable: false }}>
      <div className="settlement cash-confirmation" aria-busy={busy}>
        <small>{t('settlement.invoice')} · {id}</small>
        <dl className="bill-totals">
          <div><dt>{t('settlement.given')}</dt><dd><Money value={review.tendered} /></dd></div>
          <div><dt>{t('settlement.change')}</dt><dd><Money value={review.change} /></dd></div>
          <div><dt>{t('settlement.net')}</dt><dd><Money value={review.expected} /></dd></div>
        </dl>
        <p>{t('settlement.verify')}</p>
        <div className="cash-confirm-actions">
          <Button onClick={back} disabled={busy}>{t('settlement.back')}</Button>
          <Button type="primary" loading={busy} disabled={query.isFetching} onClick={confirmCash}>
            {busy ? t('settlement.saving') : t('settlement.received')}
          </Button>
        </div>
      </div>
    </Modal>
  }

  if (active && qrReview && due === qrReview && !pending && !data?.review && !data?.frozen && !query.isError) {
    return <Modal open centered title={t('debt.qrConfirm')} okText={t('settlement.qr')} cancelText={t('settlement.back')}
      onCancel={() => setQrReview(undefined)} okButtonProps={{disabled: busy || query.isFetching}}
      onOk={() => { setQrReview(undefined); setExpired(false); mutation.mutate('payos') }}>
      <p>{t('billing.invoiceId')} · {id}</p>
      <strong><Money value={qrReview} /></strong>
    </Modal>
  }
  const settled = active && due === 0n && !data?.review && !pending && !query.isError
  return <Modal open centered title={active ? t('settlement.final') : t('settlement.history')} footer={null}
    onCancel={close} closable={!busy} keyboard={!busy} mask={{ closable: !busy }}>
    <div className="settlement">
      <small>{t('settlement.invoice')} · {id}</small>
      {query.isPending && <Spin />}
      {!settled && (query.isError || mutation.isError) && <p role="alert">{t(paymentError(mutation.error ?? query.error))}</p>}
      {data && <>
        <dl className="bill-totals">
          <div><dt>{t('settlement.total')}</dt><dd><Money value={data.total} /></dd></div>
          <div><dt>{t('settlement.extras')}</dt><dd><Money value={data.extras} /></dd></div>
          <div><dt>{t('settlement.deposit')}</dt><dd><Money value={data.deposit} /></dd></div>
          <div><dt>{t('settlement.netPaid')}</dt><dd><Money value={data.netPaid} /></dd></div>
          <div><dt>{t('settlement.due')}</dt><dd><Money value={due} /></dd></div>
        </dl>
        {data.review && <p role="alert">{t('settlement.review')}</p>}
        {!active ? <>
          {!data.history.length && <p>{t('settlement.empty')}</p>}
          {data.history.map(item => <div className="settlement-entry" key={item.id}>
            <strong>{item.purpose === 'DEPOSIT' ? t('settlement.depositName') : item.purpose === 'REFUND' ? t('settlement.refundName') : t('settlement.finalName')} · {item.method === 'CASH' ? t('settlement.cash') : item.method === 'BANK_TRANSFER' ? t('settlement.bank') : 'payOS'} · {item.status}</strong>
            <div>{item.purpose === 'REFUND' && '−'}<Money value={item.amount} /> {item.paidAt && ' · ' + date(item.paidAt,i18n.language)}</div>
            {item.staffId && <small>{t('settlement.staff')} #{item.staffId} · </small>}
            <small>{item.orderCode ?? item.id}</small>
            {item.change != null && <div>{t('settlement.returned')} <Money value={item.change} /></div>}
          </div>)}
        </> : data.review ? null : settled ? <p className="admin-success" role="status">{t('settlement.settled')}</p>
          : pending ? <>
            <strong>payOS · {t('debt.expires')} {date(pending.expiresAt * 1000,i18n.language)}</strong>
            {expired ? <p>{t('settlement.expired')}</p>
              : pending.url && !query.isError && !(mutation.isError && mutation.variables === 'status') ? <>
                <QRCode value={pending.qr || pending.url} size={210} />
                {!pending.qr && <small>{t('settlement.camera')}</small>}
                {/* Stay in the authenticated tab. A new noopener tab has no sessionStorage. */}
                <a href={pending.url} target="_self" referrerPolicy="no-referrer">{t('settlement.link')}</a>
              </> : <p>{t('settlement.waiting')}</p>}
            <small>{t('settlement.webhook')}</small>
          </> : !!due && !data.frozen && !query.isError && (!mutation.isError ||
            (axios.isAxiosError(mutation.error) && mutation.error.response?.status === 422)) && <>
            <Segmented options={[{ label: t('settlement.cash'), value: 'cash' },{ label:'QR payOS', value:'payos' }]} value={method} disabled={busy} onChange={setMethod} />
            {method === 'cash' ? <>
              <label>{t('settlement.cashInput')}
                <Input inputMode="numeric" maxLength={16} disabled={busy} value={input} onChange={e => setInput(e.target.value)} />
              </label>
              <div>{t('settlement.change')} · <Money value={change} /></div>
              {input && change == null && <p role="alert">{t('settlement.amountError')}</p>}
              <Button type="primary" disabled={change == null || busy || query.isFetching}
                onClick={() => {
                  if (change != null && due != null) setReview({ tendered: BigInt(input), expected: due, change })
                }}>
                {t('settlement.cashButton')}
              </Button>
            </> : <Button type="primary" disabled={busy || query.isFetching} onClick={() => {
              if (bill.state === 'BALANCE_DUE') return setQrReview(due)
              setExpired(false)
              mutation.mutate('payos')
            }}>{t('settlement.qr')}</Button>}
          </>}
      </>}
      {settled ? <Button type="primary" onClick={close}>{t('settlement.close')}</Button>
        : <Button loading={busy || query.isFetching} onClick={() => mutation.mutate('status')}>{t('settlement.check')}</Button>}
    </div>
  </Modal>
}
