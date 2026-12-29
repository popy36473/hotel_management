import { Checkbox, Input, Modal } from 'antd'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { invoiceService } from '../../../services/admin/invoiceService'
import { useAuthStore } from '../../../stores/authStore'
import { Money } from './InvoiceFields'

export function DebtCheckout({ id, due, blocked }: { id: string; due: bigint; blocked: boolean }) {
  const { t } = useTranslation()
  const generation = useAuthStore(s => s.generation)
  const cache = useQueryClient()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [key] = useState(() => crypto.randomUUID())
  const save = useMutation({
    retry: false,
    mutationFn: () => invoiceService.checkoutDebt(id, due, reason.trim(), generation, key),
    onSuccess: () => setOpen(false),
    onSettled: () => {
      for (const group of ['admin-invoice','admin-bills','admin-analytics','reconciliation']) {
        void cache.invalidateQueries({ queryKey: [group, generation] })
      }
    },
  })
  const valid = confirmed && reason.trim().length > 0 && !save.isPending
  return <>
    <button className="admin-btn" onClick={() => { setConfirmed(false); setOpen(true) }}>{t('debt.checkout')}</button>
    <Modal open={open} title={t('debt.checkout')} okText={t('debt.checkout')} cancelText={t('common.close')}
      onCancel={() => { if (!save.isPending) setOpen(false) }} confirmLoading={save.isPending}
      okButtonProps={{ disabled: !valid }} onOk={() => { if (valid) save.mutate() }}>
      <div className="debt-form">
        <small>{t('billing.invoiceId')} · {id}</small>
        <strong>{t('billing.due')} · <Money value={due} /></strong>
        {blocked && <p role="status">{t('debt.locked')}</p>}
        <label>{t('debt.reason')}
          <Input.TextArea value={reason} maxLength={240} rows={3} disabled={save.isPending}
            onChange={e => { setReason(e.target.value); setConfirmed(false) }} />
        </label>
        <Checkbox checked={confirmed} disabled={save.isPending || !reason.trim()}
          onChange={e => setConfirmed(e.target.checked)}>{t('debt.attest')}</Checkbox>
        {save.isError && <div className="admin-error" role="alert">{t('debt.error')}</div>}
      </div>
    </Modal>
  </>
}
