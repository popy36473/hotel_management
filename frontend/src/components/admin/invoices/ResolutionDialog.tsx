import { useRef, useState } from 'react'
import { Checkbox, Input, Modal, Radio, QRCode, Typography } from 'antd'
import axios from 'axios'
import { useTranslation } from 'react-i18next'
import { reviewService, type Decision, type ReviewCase } from '../../../services/admin/reconciliation'
import { useAuthStore } from '../../../stores/authStore'
import { formatVnd } from '../../../utils/format'

import { banks, claimRefund, releaseRefund, type Recipient } from '../../../services/booking/refunds'
import { vietQR } from '../../../utils/vietqr'

export interface Resolution { item: ReviewCase; decision: Decision['decision'] }

export function ResolutionDialog({ request, close, saved }: {
  request: Resolution; close: () => void; saved: () => void
}) {
  const { t, i18n } = useTranslation()
  const { item, decision } = request
  const refund = decision === 'REFUND'
  const generation = useAuthStore(s => s.generation)
  const [method, setMethod] = useState<Decision['method']>(refund ? 'BANK_TRANSFER' : 'PAYOS')
  const [proof, setProof] = useState('')
  const [note, setNote] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef<{ key: string; payload: string } | null>(null)
  const sending = useRef(false)
  const [recipient,setRecipient] = useState<Recipient>()
  const account = recipient?.account
  const memo = 'Hoan coc ' + item.bookingId.slice(0,8).toUpperCase()
  const qr = account && vietQR(account.bank,account.number,item.amount,memo)
  async function handleClaim() {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setError('')
    try {
      if (recipient) {
        await releaseRefund(item.bookingId,recipient.revision,generation)
        close()
      } else {
        const result = await claimRefund(item.bookingId,generation)
        if (result.amount !== item.amount) throw new Error()
        setRecipient(result)
      }
    } catch {
      setError('refund.error')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  const normalized = proof.trim().toUpperCase()
  const valid = (!item.submission || !!recipient) && note.trim() && confirmed && (!refund || (/^[A-Z0-9][A-Z0-9_./-]{3,79}$/u.test(normalized)
    && normalized !== item.reference?.toUpperCase()))
  const title = t(refund ? 'reconciliation.refund' : 'reconciliation.apply')
  async function submit() {
    if (!valid || sending.current) return
    sending.current = true
    setBusy(true)
    setError('')
    try {
      const action = { decision, method, refundRevision: recipient?.revision, proof: refund ? normalized : null, note: note.trim() }
      const payload = JSON.stringify(action)
      if (requestId.current?.payload !== payload) requestId.current = { key: crypto.randomUUID(), payload }
      await reviewService.resolve(item, action, requestId.current.key, generation)
      saved()
    } catch (cause) {
      setError(axios.isAxiosError(cause) && [400,409].includes(cause.response?.status ?? 0)
        ? 'reconciliation.conflict' : 'reconciliation.uncertain')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  return <Modal open centered title={title} okText={title} cancelText={t('common.close')}
    onOk={submit} confirmLoading={busy} okButtonProps={{ disabled: !valid }} closable={!busy}
    onCancel={() => { if (!sending.current) close() }} cancelButtonProps={{ disabled: busy }}>
    <div className="recon-form">
      <div className="recon-confirm">
        {t('reconciliation.invoice')} #{item.bookingId.slice(0,8).toUpperCase()} · {item.reference}
        <strong>{formatVnd(item.amount, i18n.language)}</strong>
        {t(refund ? 'reconciliation.refundHelp' : 'reconciliation.applyHelp')}
      </div>
      {item.submission && <div className="refund-transfer">
        {account ? <>
          <strong>{banks[account.bank]} · {account.holder}</strong>
          <Typography.Text copyable={{text:account.number}}>{account.number}</Typography.Text>
          <Typography.Text copyable={{text:memo}}>{memo}</Typography.Text>
          {method === 'BANK_TRANSFER' && qr && <QRCode value={qr} size={208} />}
          <b>{t('refund.verify')}</b>
        </> : <p>{t('refund.lockHelp')}</p>}
        <button className="admin-btn" disabled={busy || (!!recipient && (confirmed || !!proof))} onClick={handleClaim}>
          {t(recipient ? 'refund.release' : 'refund.claim')}
        </button>
      </div>}
      {refund && <>
        <div>
          <b>{t('reconciliation.method')}</b>
          <Radio.Group disabled={busy} value={method} onChange={e => { setMethod(e.target.value); setConfirmed(false) }}>
            <Radio value="BANK_TRANSFER">{t('reconciliation.BANK_TRANSFER')}</Radio>
            <Radio value="CASH">{t('reconciliation.CASH')}</Radio>
          </Radio.Group>
        </div>
        <label>{t('reconciliation.proof')}
          <Input maxLength={80} value={proof} disabled={busy} placeholder={t('reconciliation.proofHint')}
            onChange={e => setProof(e.target.value)} />
        </label>
      </>}
      <label>{t('reconciliation.note')}
        <Input.TextArea value={note} disabled={busy} maxLength={240} rows={2}
          onChange={e => setNote(e.target.value)} placeholder={t('reconciliation.hint')} />
      </label>
      <Checkbox disabled={busy || (!!item.submission && !recipient)} checked={confirmed} onChange={e => setConfirmed(e.target.checked)}>
        {t(refund ? 'reconciliation.attest' : 'reconciliation.applyAttest')}
      </Checkbox>
      {error && <div role="alert" className="admin-error">{t(error)}</div>}
    </div>
  </Modal>
}
