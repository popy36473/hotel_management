import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Input, Modal, QRCode, Segmented, Spin } from 'antd'
import axios from 'axios'
import type { Invoice } from '../../../services/admin/invoiceService'
import { changeDue, settlement } from '../../../services/admin/settlement'
import { ResubmitRequired } from '../../../services/auth/session'
import { useAuthStore } from '../../../stores/authStore'
import { Money } from './InvoiceFields'

const date = (time: string | number) => new Date(time).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
type Props = { bill: Invoice; active: boolean }
type CashReview = { tendered: bigint; expected: bigint; change: bigint }
type Action = 'payos' | 'status' | CashReview

function paymentError(error: unknown) {
  if (axios.isAxiosError(error) && error.response?.status === 422) {
    return 'payOS từ chối tạo liên kết. Bạn có thể thử lại.'
  }
  if (error instanceof ResubmitRequired) return 'Phiên đăng nhập vừa được làm mới. Kiểm tra trạng thái trước khi xác nhận lại.'
  if (axios.isAxiosError(error) && error.response?.status === 409) {
    return 'Số dư hoặc trạng thái hóa đơn đã thay đổi. Kiểm tra lại trước khi thu tiền.'
  }
  return 'Chưa xác minh được kết quả. Không thu lại tiền. Hãy kiểm tra trạng thái giao dịch.'
}

export function Settlement({ bill, active }: Props) {
  const [mode, setMode] = useState<'pay' | 'history'>()
  return <>
    <button className="admin-btn" onClick={() => setMode('history')}>Lịch sử giao dịch</button>
    {active && bill.deposit_status === 'PAID' && !!bill.balance_due && !bill.reviewing &&
      <button className="admin-btn primary" onClick={() => setMode('pay')}>Thanh toán</button>}
    {mode && <Dialog bill={bill} active={active && mode === 'pay'} close={() => setMode(undefined)} />}
  </>
}

function Dialog({ bill, active, close }: Props & { close: () => void }) {
  const id = bill.booking_id
  const generation = useAuthStore(s => s.generation)
  const api = settlement(id, generation)
  const cache = useQueryClient()
  const [method, setMethod] = useState('Tiền mặt')
  const [input, setInput] = useState('')
  const [cashKey] = useState(() => crypto.randomUUID())
  const [review, setReview] = useState<CashReview>()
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
    for (const group of ['admin-invoice','admin-bills','admin-analytics']) {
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
    return <Modal open centered title="Xác nhận thu tiền mặt" footer={null} onCancel={back}
      closable={!busy} keyboard={!busy} mask={{ closable: false }}>
      <div className="settlement cash-confirmation" aria-busy={busy}>
        <small>Hóa đơn · {id}</small>
        <dl className="bill-totals">
          <div><dt>Khách đưa</dt><dd><Money value={review.tendered} /></dd></div>
          <div><dt>Tiền thừa trả khách</dt><dd><Money value={review.change} /></dd></div>
          <div><dt>Thực thu</dt><dd><Money value={review.expected} /></dd></div>
        </dl>
        <p>Chỉ xác nhận sau khi đã nhận tiền mặt từ khách.</p>
        <div className="cash-confirm-actions">
          <Button onClick={back} disabled={busy}>Quay lại</Button>
          <Button type="primary" loading={busy} disabled={query.isFetching} onClick={confirmCash}>
            {busy ? 'Đang ghi nhận…' : 'Đã nhận tiền'}
          </Button>
        </div>
      </div>
    </Modal>
  }

  const settled = active && due === 0n && !data?.review && !pending && !query.isError
  return <Modal open centered title={active ? 'Thanh toán cuối kỳ' : 'Lịch sử giao dịch'} footer={null}
    onCancel={close} closable={!busy} keyboard={!busy} mask={{ closable: !busy }}>
    <div className="settlement">
      <small>Hóa đơn · {id}</small>
      {query.isPending && <Spin />}
      {!settled && (query.isError || mutation.isError) && <p role="alert">{paymentError(mutation.error ?? query.error)}</p>}
      {data && <>
        <dl className="bill-totals">
          <div><dt>Tổng hóa đơn</dt><dd><Money value={data.total} /></dd></div>
          <div><dt>Phí dịch vụ đã tính</dt><dd><Money value={data.extras} /></dd></div>
          <div><dt>Cọc đã nhận</dt><dd><Money value={data.deposit} /></dd></div>
          <div><dt>Đã thanh toán</dt><dd><Money value={data.netPaid} /></dd></div>
          <div><dt>Còn phải thu</dt><dd><Money value={due} /></dd></div>
        </dl>
        {data.review && <p role="alert">Có giao dịch cần đối soát. Tạm dừng thu và trả phòng.</p>}
        {!active ? <>
          {!data.history.length && <p>Chưa có giao dịch.</p>}
          {data.history.map(item => <div className="settlement-entry" key={item.id}>
            <strong>{item.purpose === 'DEPOSIT' ? 'Cọc' : item.purpose === 'REFUND' ? 'Hoàn tiền' : 'Cuối kỳ'} · {item.method === 'CASH' ? 'Tiền mặt' : item.method === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'payOS'} · {item.status}</strong>
            <div>{item.purpose === 'REFUND' && '−'}<Money value={item.amount} /> {item.paidAt && ' · ' + date(item.paidAt)}</div>
            {item.staffId && <small>Nhân viên #{item.staffId} · </small>}
            <small>{item.orderCode ?? item.id}</small>
            {item.change != null && <div>Đã trả lại <Money value={item.change} /></div>}
          </div>)}
        </> : data.review ? null : settled ? <p className="admin-success" role="status">Đã thanh toán đủ.</p>
          : pending ? <>
            <strong>payOS · Hạn {date(pending.expiresAt * 1000)}</strong>
            {expired ? <p>Đã hết hạn. Kiểm tra trạng thái trước khi tạo mã khác.</p>
              : pending.url && !query.isError && !(mutation.isError && mutation.variables === 'status') ? <>
                <QRCode value={pending.qr || pending.url} size={210} />
                {!pending.qr && <small>Quét bằng camera để mở trang thanh toán payOS.</small>}
                {/* Stay in the authenticated tab. A new noopener tab has no sessionStorage. */}
                <a href={pending.url} target="_self" referrerPolicy="no-referrer">Mở trang thanh toán payOS</a>
              </> : <p>Đang xác minh liên kết. Không thu thêm tiền.</p>}
            <small>Chỉ ghi nhận sau khi máy chủ xác minh webhook payOS.</small>
          </> : !!due && !data.frozen && !query.isError && (!mutation.isError ||
            (axios.isAxiosError(mutation.error) && mutation.error.response?.status === 422)) && <>
            <Segmented options={['Tiền mặt','QR payOS']} value={method} disabled={busy} onChange={setMethod} />
            {method === 'Tiền mặt' ? <>
              <label>Khách đưa (VNĐ)
                <Input inputMode="numeric" maxLength={16} disabled={busy} value={input} onChange={e => setInput(e.target.value)} />
              </label>
              <div>Tiền thừa trả khách · <Money value={change} /></div>
              {input && change == null && <p role="alert">Nhập số tiền nguyên, ít nhất bằng số tiền còn phải thu.</p>}
              <Button type="primary" disabled={change == null || busy || query.isFetching}
                onClick={() => {
                  if (change != null && due != null) setReview({ tendered: BigInt(input), expected: due, change })
                }}>
                Ghi nhận tiền mặt
              </Button>
            </> : <Button type="primary" disabled={busy} onClick={() => { setExpired(false); mutation.mutate('payos') }}>Tạo QR payOS</Button>}
          </>}
      </>}
      {settled ? <Button type="primary" onClick={close}>Về hóa đơn</Button>
        : <Button loading={busy || query.isFetching} onClick={() => mutation.mutate('status')}>Kiểm tra lại trạng thái</Button>}
    </div>
  </Modal>
}
