import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, CheckCircle2, ListChecks, QrCode, Search, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { RefreshButton, RequestError } from '../../components/admin/AdminFeedback'
import { ResolutionDialog, type Resolution } from '../../components/admin/invoices/ResolutionDialog'
import { usePageTitle } from '../../hooks/usePageTitle'
import { reviewService, type ReviewCase, type ReviewRecord } from '../../services/admin/reconciliation'
import { useAuthStore } from '../../stores/authStore'
import { formatVnd } from '../../utils/format'
import '../../styles/reconciliation.css'

const tabs = ['open','links','history'] as const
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
  const canApply = item.category === 'FINAL' && item.eligible && item.amount === item.expected
    && data?.referenceMatched && data.status === 'PAID' && data.received === item.amount
  return <>
    <div className="recon-actions">
      <button className="admin-btn" disabled={isFetching} onClick={() => void refetch()}>
        <QrCode size={16} />{t(isFetching ? 'common.loading' : 'reconciliation.check')}
      </button>
      {item.eligible && !link && <button className="admin-btn primary" disabled={isFetching}
        onClick={() => choose({ item, decision: 'REFUND' })}>{t('reconciliation.refund')}</button>}
      {canApply && !error && !isFetching && <button className="admin-btn"
        onClick={() => choose({ item, decision: 'APPLY' })}>{t('reconciliation.apply')}</button>}
    </div>
    {!item.eligible && !link && <p className="recon-warning">{t('reconciliation.blocked')}</p>}
    {error ? <p className="recon-warning" role="alert">{t('reconciliation.checkError')}</p>
      : data && <div className="recon-result" role="status">
        <b>{data.status}</b> · {t('reconciliation.checked')} {data.received == null ? '—' : formatVnd(data.received, i18n.language)}
        <p>{t(link ? data.status === 'PAID' || (data.received ?? 0n) > 0n
          ? 'reconciliation.paidNoHook' : 'reconciliation.track'
          : data.referenceMatched ? 'reconciliation.matched' : 'reconciliation.mismatch')}</p>
      </div>}
  </>
}

function Entry({ item, choose }: { item: ReviewCase | ReviewRecord; choose: (r: Resolution) => void }) {
  const { t, i18n } = useTranslation()
  const saved = 'decision' in item
  const at = saved ? item.recordedAt : item.observed
  const amount = (value: bigint) => formatVnd(value, i18n.language)
  const link = item.category.endsWith('_LINK')
  const label = saved ? 'amount' : link ? 'expected' : ['DEPOSIT','EXCESS'].includes(item.category) ? 'returnAmount' : 'actual'
  return <article className="admin-box recon-card">
    <div className="recon-info">
      <h2>{t('reconciliation.' + item.category)}</h2>
      <Link to={'/admin/invoices/' + item.bookingId} title={item.bookingId}>
        {t('reconciliation.invoice')} #{item.bookingId.slice(0,8).toUpperCase()}<ArrowUpRight size={14} />
      </Link>
      {at && <time dateTime={at}>{new Date(at).toLocaleString(i18n.language, { timeZone: 'Asia/Ho_Chi_Minh' })}</time>}
    </div>
    <div className="recon-refs">
      <span>{t('reconciliation.order')} · <b>{item.orderCode}</b></span>
      {item.reference && <span>{t('reconciliation.reference')} · <b>{item.reference}</b></span>}
      {saved && <span>{t('reconciliation.staff')} #{item.staffId} · {t('reconciliation.' + item.method)}</span>}
    </div>
    <div className="recon-amount">
      {t('reconciliation.' + label)}
      <strong>{saved || item.currency === 'VND' ? amount(item.amount) : String(item.amount) + ' ' + (item.currency ?? '—')}</strong>
      {!saved && item.amount !== item.expected && <small>{t('reconciliation.expected')} · {amount(item.expected)}</small>}
    </div>
    {saved ? <div className="recon-record">
      <b><CheckCircle2 size={16} />{t('reconciliation.' + item.decision)}</b>
      {item.proof && <span>{t('reconciliation.proof')} · {item.proof}</span>}
      <span>{item.note}</span>
    </div> : <Actions item={item} choose={choose} />}
  </article>
}

export default function ReconciliationPage() {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const generation = useAuthStore(s => s.generation)
  const admin = useAuthStore(s => s.user?.role === 'ADMIN')
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('booking') ?? '')
  const [tab, setTab] = useState<Tab>()
  const [visible, setVisible] = useState(12)
  const [request, setRequest] = useState<Resolution>()
  const [result, setResult] = useState('')
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['reconciliation', generation], enabled: admin, gcTime: 0, retry: false,
    queryFn: ({ signal }) => reviewService.list(signal), refetchOnWindowFocus: true,
  })
  usePageTitle(t('admin.reconciliation'))
  const term = search.trim().toLowerCase().replace(/^#/u, '')
  const matches = (v: ReviewCase | ReviewRecord) => [v.bookingId, v.reference, String(v.orderCode),
    'proof' in v && v.proof].some(value => value && value.toLowerCase().includes(term))
  const cases = data?.cases.filter(matches) ?? []
  const groups = {
    open: cases.filter(v => !v.category.endsWith('_LINK')),
    links: cases.filter(v => v.category.endsWith('_LINK')),
    history: data?.history.filter(matches) ?? [],
  }
  const current = tab ?? tabs.find(key => groups[key].length > 0) ?? 'open'
  function saved() {
    setResult(request?.decision ?? '')
    setRequest(undefined)
    setTab('history')
    setVisible(12)
    for (const group of ['reconciliation','settlement','admin-invoice','admin-bills','admin-analytics']) {
      void cache.invalidateQueries({ queryKey: [group, generation] })
    }
  }
  return <section className="recon">
    <header>
      <div><h1>{t('admin.reconciliation')}</h1><p>{t('reconciliation.subtitle')}</p></div>
      <RefreshButton refresh={() => void refetch()} busy={isFetching} />
    </header>
    <div className="recon-controls">
      <nav aria-label={t('admin.reconciliation')}>
        {tabs.map(key => <button key={key} aria-pressed={current === key}
          onClick={() => { setTab(key); setVisible(12); setResult('') }}>
          {t('reconciliation.' + key)} <b>{groups[key].length}</b>
        </button>)}
      </nav>
      <div className="recon-search">
        <Search size={16} /><input aria-label={t('reconciliation.search')} value={search}
          onChange={e => { setSearch(e.target.value); setVisible(12) }} placeholder={t('reconciliation.search')} />
        {search && <button aria-label={t('reconciliation.clear')} onClick={() => {
          setSearch(''); setParams({}, { replace: true }); setVisible(12); setTab(undefined)
        }}><X size={16} /></button>}
      </div>
    </div>
    {result && <div className="admin-success" role="status"><CheckCircle2 size={16} />{t('reconciliation.' + result)}</div>}
    {error ? <RequestError error={error} busy={isFetching} retry={refetch} />
      : !data ? <p role="status">{t('common.loading')}</p>
      : !groups[current].length ? <div className="admin-box recon-empty"><ListChecks />{t('reconciliation.none')}</div>
      : groups[current].slice(0,visible).map(item => <Entry key={item.bookingId + item.caseId + current} item={item} choose={setRequest} />)}
    {!error && groups[current].length > visible &&
      <button className="admin-btn" onClick={() => setVisible(visible + 12)}>{t('reconciliation.more')}</button>}
    {request && <ResolutionDialog request={request} close={() => { setRequest(undefined); void refetch() }} saved={saved} />}
  </section>
}
