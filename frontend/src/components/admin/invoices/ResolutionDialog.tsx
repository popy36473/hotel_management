import { useRef, useState } from 'react'
import { Checkbox, Input, Modal, Radio } from 'antd'
import axios from 'axios'
import { useTranslation } from 'react-i18next'
import { reviewService, type Decision, type ReviewCase } from '../../../services/admin/reconciliation'
import { useAuthStore } from '../../../stores/authStore'
import { formatVnd } from '../../../utils/format'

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
  const normalized = proof.trim().toUpperCase()
  const valid = note.trim() && confirmed && (!refund || (/^[A-Z0-9][A-Z0-9_./-]{3,79}$/u.test(normalized)
    && normalized !== item.reference?.toUpperCase()))
  const title = t(refund ? 'reconciliation.refund' : 'reconciliation.apply')
  async function submit() {
    if (!valid || sending.current) return
    sending.current = true
    setBusy(true)
    setError('')
    try {
      const action = { decision, method, proof: refund ? normalized : null, note: note.trim() }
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
      {refund && <>
        <div>
          <b>{t('reconciliation.method')}</b>
          <Radio.Group disabled={busy} value={method} onChange={e => setMethod(e.target.value)}>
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
      <Checkbox disabled={busy} checked={confirmed} onChange={e => setConfirmed(e.target.checked)}>
        {t(refund ? 'reconciliation.attest' : 'reconciliation.applyAttest')}
      </Checkbox>
      {error && <div role="alert" className="admin-error">{t(error)}</div>}
    </div>
  </Modal>
}
