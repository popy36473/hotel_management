import { useState } from 'react'
import { Modal, Pagination } from 'antd'
import { bookingService } from '../../services/booking/bookingService'
import { hotelDay } from '../../utils/analyticsDates'
import { RoomNumber } from '../../components/admin/invoices/InvoiceFields'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, CheckCircle2, ListChecks, QrCode, Search, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { RefreshButton, RequestError } from '../../components/admin/AdminFeedback'
import { ResolutionDialog, type Resolution } from '../../components/admin/invoices/ResolutionDialog'
import { usePageTitle } from '../../hooks/usePageTitle'
import { payable, reviewService, type Activity, type Debt, type ReviewCase, type ReviewRecord } from '../../services/admin/reconciliation'
import { useAuthStore } from '../../stores/authStore'
import { formatVnd } from '../../utils/format'
import '../../styles/reconciliation.css'

const tabs = ['debts','open','links','refunds','history'] as const
type Tab = typeof tabs[number]

function Actions({ item, choose }: { item: ReviewCase; choose: (r: Resolution) => void }) {
  const generation = useAuthStore(s => s.generation)
  const { t, i18n } = useTranslation()
  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['inspect-payment', generation, item.bookingId, item.caseId, item.amount.toString()],
    queryFn: ({ signal }) => reviewService.inspect(item, signal),
    enabled: false, gcTime: 0, retry: false,
  })
  const link = item.category.endsWith('_LINK')
  const cache = useQueryClient()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function refresh() {
    if (busy) return
    setBusy(true)
    try {
      const result = await reviewService.refresh(item,generation)
      setMessage(result.pending ? 'debt.locked' : '')
    } catch {
      setMessage('debt.failed')
    } finally {
      setConfirm(false)
      setBusy(false)
      for (const group of ['reconciliation','settlement','admin-invoice','admin-bills']) {
        void cache.invalidateQueries({ queryKey: [group,generation] })
      }
    }
  }
  const staff = useAuthStore(s => s.user?.id)
  const locked = !!item.submission?.handler && item.submission.handler !== staff
  const eligible = item.eligible || (!!data?.referenceMatched && !error)
  const canApply = item.category === 'FINAL' && eligible && item.amount === item.expected
    && (item.remaining == null || item.remaining === item.amount)
    && data?.referenceMatched && data.status === 'PAID' && data.received === item.amount
  return <>
    {item.category === 'DEPOSIT' && eligible && <strong>
      {t(!item.submission ? 'refund.waiting' : item.submission.handler ? 'refund.processing' : 'refund.ready')}
      {item.submission?.handler && ' · #' + item.submission.handler}
    </strong>}
    <div className="recon-actions">
      {item.category === 'FINAL_LINK' && <button className="admin-btn primary" disabled={busy || isFetching}
        onClick={() => setConfirm(true)}>{t('debt.refresh')}</button>}
      <Modal open={confirm} title={t('debt.refresh')} onCancel={() => setConfirm(false)} onOk={refresh}
        confirmLoading={busy} okText={t('debt.refresh')} cancelText={t('common.close')}>
        <strong>#{item.orderCode} · {formatVnd(item.expected,i18n.language)}</strong>
        <p>{t('debt.releaseHelp')}</p>
      </Modal>
      <button className="admin-btn" disabled={isFetching} onClick={() => void refetch()}>
        <QrCode size={16} />{t(isFetching ? 'common.loading' : 'reconciliation.check')}
      </button>
      {eligible && !link && <button className="admin-btn primary" disabled={isFetching || locked}
        onClick={() => choose({ item, decision: 'REFUND' })}>{t(item.submission ? 'refund.view' : 'reconciliation.refund')}</button>}
      {canApply && !error && !isFetching && <button className="admin-btn"
        onClick={() => choose({ item, decision: 'APPLY' })}>{t('reconciliation.apply')}</button>}
    </div>
    {message && <p className="recon-warning" role="status">{t(message)}</p>}
    {!eligible && !link && <p className="recon-warning">{t('reconciliation.blocked')}</p>}
    {error ? <p className="recon-warning" role="alert">{t('reconciliation.checkError')}</p>
      : data && <div className="recon-result" role="status">
        <b>{data.status}</b> · {t('reconciliation.checked')} {data.received == null ? '—' : formatVnd(data.received, i18n.language)}
        <p>{t(link ? data.status === 'PAID' || (data.received ?? 0n) > 0n
          ? 'reconciliation.paidNoHook' : 'reconciliation.track'
          : data.referenceMatched ? 'reconciliation.matched' : 'reconciliation.mismatch')}</p>
      </div>}
  </>
}

function Entry({ item, choose, guest }: { item: ReviewCase | ReviewRecord; choose: (r: Resolution) => void; guest: string }) {
  const { t, i18n } = useTranslation()
  const saved = 'decision' in item
  const at = saved ? item.recordedAt : item.createdAt ?? item.observed
  const amount = (value: bigint) => formatVnd(value, i18n.language)
  const link = item.category.endsWith('_LINK')
  const label = saved ? 'amount' : link ? 'expected' : payable(item) ? 'returnAmount' : 'actual'
  return <article className="admin-box recon-card">
    <div className="recon-info">
      <h2>{t('reconciliation.' + item.category)}</h2>
      <span>{guest}</span>
      <Link to={'/admin/invoices/' + item.bookingId} title={item.bookingId}>
        {t('reconciliation.invoice')} #{item.bookingId}<ArrowUpRight size={14} />
      </Link>
      {at && <time dateTime={at}>{new Date(at).toLocaleString(i18n.language, { timeZone: 'Asia/Ho_Chi_Minh' })}</time>}
    </div>
    <div className="recon-refs">
      <span>{t('reconciliation.order')} · <b>{item.orderCode}</b></span>
      {!saved && item.transactionId && <small>{item.transactionId}</small>}
      {!saved && item.expiresAt && <span>{t('debt.expires')} · {new Date(item.expiresAt * 1000).toLocaleString(i18n.language, {timeZone:'Asia/Ho_Chi_Minh'})}</span>}
      {item.reference && <span>{t('reconciliation.reference')} · <b>{item.reference}</b></span>}
      {saved && <span>{t('reconciliation.staff')} #{item.staffId} · {t('reconciliation.' + item.method)}</span>}
    </div>
    <div className="recon-amount">
      {t('reconciliation.' + label)}
      <strong>{saved || item.currency === 'VND' ? amount(item.amount) : String(item.amount) + ' ' + (item.currency ?? '—')}</strong>
      {!saved && link && <span>payOS · {item.providerStatus ?? '—'} · {item.received == null ? '—' : amount(item.received)}</span>}
      {!saved && !payable(item) && <span>{t('debt.' + issue(item))}</span>}
      {!saved && item.amount !== item.expected && <small>{t('reconciliation.expected')} · {amount(item.expected)}</small>}
    </div>
    {saved ? <div className="recon-record">
      <b><CheckCircle2 size={16} />{t('reconciliation.' + item.decision)}</b>
      {item.proof && <span>{t('reconciliation.proof')} · {item.proof}</span>}
      <span>{item.note}</span>
    </div> : <Actions item={item} choose={choose} />}
  </article>
}

function issue(item: ReviewCase) {
  if (item.issue) return item.issue
  if (!item.category.endsWith('_LINK')) return item.amount !== item.expected ? 'WRONG_AMOUNT' : 'REVIEW'
  return item.expiresAt && item.expiresAt * 1000 <= Date.now() ? 'EXPIRED' : 'PENDING'
}

type Row = Debt | Activity | ReviewCase | ReviewRecord

function state(item: Row) {
  if ('due' in item) return item.blocked ? 'LOCKED' : 'DUE'
  if ('action' in item) return item.action
  if ('decision' in item) return item.decision
  return payable(item) ? item.category : issue(item)
}

function time(item: Row) {
  return 'expected' in item ? item.createdAt ?? item.observed : item.recordedAt
}

function LedgerEntry({ item, guest }: { item: Debt | Activity; guest: string }) {
  const { t, i18n } = useTranslation()
  const money = (v: bigint) => formatVnd(v,i18n.language)
  const debt = 'due' in item
  const path = '/admin/invoices/' + item.bookingId
  return <article className="admin-box recon-card">
    <div className="recon-info">
      <h2>{guest}</h2>
      <Link to={path}>{t('billing.invoiceId')} · {item.bookingId}</Link>
      {debt && item.room && <span>{t('inventory.roomNumber')} · <RoomNumber id={item.room} /></span>}
      {item.recordedAt && <time>{new Date(item.recordedAt).toLocaleString(i18n.language,{timeZone:'Asia/Ho_Chi_Minh'})}</time>}
    </div>
    <div className="recon-refs">
      <b>{t('debt.' + state(item))}</b>
      {item.staffId && <span>{t('reconciliation.staff')} #{item.staffId}</span>}
      <span>{debt ? item.reason : item.note + ' · ' + item.result}</span>
      {!debt && <span>{item.orderCode} {item.reference}</span>}
    </div>
    <div className="recon-amount">
      {debt && <><span>{t('billing.total')} · {money(item.total)}</span>
        <span>{t('billing.paid')} · {money(item.paid)}</span>{t('billing.due')}</>}
      <strong>{money(debt ? item.due : item.amount)}</strong>
    </div>
    {debt && <div className="recon-actions">
      {item.blocked && <span>{t('debt.locked')}</span>}
      <Link className="admin-btn primary" to={path} state={{ collect: !item.blocked }}>
        {t(item.blocked ? 'billing.receipt' : 'debt.collect')}</Link>
    </div>}
  </article>
}

export default function ReconciliationPage() {
  const { t, i18n } = useTranslation()
  const cache = useQueryClient()
  const generation = useAuthStore(s => s.generation)
  const admin = useAuthStore(s => s.user?.role === 'ADMIN')
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('booking') ?? '')
  const [tab, setTab] = useState<Tab>()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [request, setRequest] = useState<Resolution>()
  const [result, setResult] = useState('')
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['reconciliation', generation], enabled: admin, gcTime: 0, retry: false,
    queryFn: ({ signal }) => reviewService.list(signal), refetchInterval: 60000, refetchOnWindowFocus: true,
  })
  usePageTitle(t('admin.reconciliation'))
  const term = search.trim().toLowerCase().replace(/^#/u, '')
  const all: Row[] = data ? [...data.cases,...data.history,...data.debts,...data.activities] : []
  const customers = new Map<number, string>()
  for (const row of all) if (row.customer) customers.set(row.customer, row.bookingId)
  const stays = Array.from(customers, ([customer,id]) => ({id,customer}))
  const contacts = useQuery({
    queryKey: ['recon-guests', generation, stays], enabled: admin && !!stays.length,
    queryFn: async ({signal}) => {
      const names: Record<number,string> = {}
      for (let i = 0; i < stays.length; i += 50) {
        const profiles = await bookingService.guestContacts(stays.slice(i,i+50),signal)
        for (const p of profiles) names[p.id] = [p.full_name,p.phone].filter(Boolean).join(' · ')
      }
      return names
    }, gcTime: 0, retry: false,
  })
  const guest = (v: Row) => v.customer ? (contacts.data?.[v.customer] ?? '') + ' #' + v.customer : ''
  function matches(v: Row) {
    const date = time(v)
    const day = date ? hotelDay(new Date(date)) : ''
    if ((from && day < from) || (to && (!day || day > to)) || (status && status !== state(v))) return false
    return [v.bookingId,guest(v),'reference' in v && v.reference,'transactionId' in v && v.transactionId,
      'orderCode' in v && v.orderCode, 'proof' in v && v.proof].some(value => value && String(value).toLowerCase().includes(term))
  }
  const submissions = new Map(data?.submissions.map(v => [v.bookingId,v]))
  const cases = (data?.cases ?? []).map(v => v.category === 'DEPOSIT'
    ? { ...v, submission: submissions.get(v.bookingId) } : v)
  const groups: Record<Tab,Row[]> = {
    debts: data?.debts ?? [],
    open: cases.filter(payable),
    refunds: cases.filter(v => v.category === 'DEPOSIT' && payable(v)),
    links: cases.filter(v => !payable(v)),
    history: [...(data?.history ?? []),...(data?.activities ?? [])]
      .sort((a,b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt)),
  }
  const current = tab ?? tabs.find(key => groups[key].some(matches)) ?? 'debts'
  const rows = groups[current].filter(matches)
  const currentPage = Math.min(page,Math.max(1,Math.ceil(rows.length / 12)))
  const summary = [
    formatVnd(data?.debts.reduce((sum,v) => sum+v.due,0n) ?? 0n,i18n.language),
    formatVnd(cases.filter(payable).reduce((sum,v) => sum+v.amount,0n),i18n.language),
    groups.links.length,
  ]
  function saved() {
    setResult(request?.decision ?? '')
    setRequest(undefined)
    setStatus(''); setTab('history')
    setPage(1)
    for (const group of ['reconciliation','settlement','admin-invoice','admin-bills','admin-analytics']) {
      void cache.invalidateQueries({ queryKey: [group, generation] })
    }
  }
  return <section className="recon">
    <header>
      <div><h1>{t('admin.reconciliation')}</h1><p>{t('reconciliation.subtitle')}</p></div>
      <RefreshButton refresh={() => void refetch()} busy={isFetching} />
    </header>
    {data && !error && <div className="recon-totals">
      {summary.map((v,i) => <div className="admin-box" key={i}>{t('reconciliation.' + tabs[i])}<strong>{v}</strong></div>)}
    </div>}
    <div className="recon-controls">
      <nav aria-label={t('admin.reconciliation')}>
        {tabs.map(key => <button key={key} aria-pressed={current === key}
          onClick={() => { setStatus(''); setTab(key); setPage(1); setResult('') }}>
          {t('reconciliation.' + key)} <b>{groups[key].filter(matches).length}</b>
        </button>)}
      </nav>
      <div className="recon-search">
        <Search size={16} /><input aria-label={t('reconciliation.search')} value={search}
          onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder={t('reconciliation.search')} />
        {search && <button aria-label={t('reconciliation.clear')} onClick={() => {
          setSearch(''); setParams({}, { replace: true }); setPage(1); setTab(undefined)
        }}><X size={16} /></button>}
      </div>
    </div>
    <div className="recon-filters">
      <label>{t('debt.status')} <select value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}>
        <option value="">{t('debt.all')}</option>
        {[...new Set(all.map(state))].map(key => <option key={key} value={key}>
          {t(['DEPOSIT','EXCESS','EXTRA_DEPOSIT','FINAL','REFUND','APPLY'].includes(key) ? 'reconciliation.' + key : 'debt.' + key)}
        </option>)}
      </select></label>
      <label>{t('debt.from')} <input type="date" value={from} max={to} onChange={e => { setFrom(e.target.value); setPage(1) }} /></label>
      <label>{t('debt.to')} <input type="date" value={to} min={from} onChange={e => { setTo(e.target.value); setPage(1) }} /></label>
    </div>
    {from && to && from > to && <p role="alert">{t('debt.invalidRange')}</p>}
    {contacts.isError && <p role="alert">{t('billing.contactError')}</p>}
    {result && <div className="admin-success" role="status"><CheckCircle2 size={16} />{t('reconciliation.' + result)}</div>}
    {error ? <RequestError error={error} busy={isFetching} retry={refetch} />
      : !data ? <p role="status">{t('common.loading')}</p>
      : !rows.length ? <div className="admin-box recon-empty"><ListChecks />{t('reconciliation.none')}</div>
      : rows.slice((currentPage-1)*12,currentPage*12).map(item =>
        'caseId' in item ? <Entry key={item.bookingId + item.caseId + current} item={item} guest={guest(item)} choose={setRequest} />
          : <LedgerEntry key={item.bookingId + state(item) + time(item) + ('orderCode' in item ? item.orderCode : '')}
            item={item} guest={guest(item)} />)}
    <Pagination current={currentPage} total={rows.length} onChange={setPage} pageSize={12} hideOnSinglePage showSizeChanger={false} />
    {request && <ResolutionDialog request={request} close={() => { setRequest(undefined); void refetch() }} saved={saved} />}
  </section>
}
