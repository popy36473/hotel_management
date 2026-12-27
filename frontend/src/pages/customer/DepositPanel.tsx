import { useEffect } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { QueryError } from '../../components/common/QueryState'
import { bookingService, type Booking } from '../../services/booking/bookingService'
import { useAuthStore } from '../../stores/authStore'
import { authErrors } from '../../utils/authForm'
import { formatVnd } from '../../utils/format'

export function DepositPanel({ booking, refresh }: { booking: Booking; refresh: () => void }) {
  const { t, i18n } = useTranslation()
  const { id, state } = booking
  const generation = useAuthStore(s => s.generation)
  const payment = useQuery({
    queryKey: ['deposit', generation, id, state],
    queryFn: ({ signal }) => bookingService.deposit(id, signal),
    staleTime: 0, retry: false,
    refetchOnWindowFocus: true,
    gcTime: 0,
    refetchInterval: query => {
      const { error, errorUpdateCount } = query.state
      if (error) return axios.isAxiosError(error)
        && error.response?.status === 404 && errorUpdateCount < 5 ? 4000 : false
      const status = query.state.data?.status
      return !status || status === 'PENDING' || status === 'WAITING' ? 4000 : false
    },
  })
  const { refetch } = payment
  useEffect(() => {
    // A browser may restore the checkout's previous page from the back/forward cache.
    function restore(event: PageTransitionEvent) {
      if (event.persisted) {
        refresh()
        void refetch()
      }
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [refresh, refetch])
  const checkout = useMutation({
    mutationFn: ({ orderCode, amount }: { orderCode: number; amount: bigint }) =>
      bookingService.link(id, orderCode, amount),
    retry: false, gcTime: 0, networkMode: 'always',
    onSettled: () => { refresh(); void refetch() },
  })

  const data = payment.data
  const missing = axios.isAxiosError(payment.error) && payment.error.response?.status === 404
  if (missing || (axios.isAxiosError(payment.error) && payment.error.response?.status === 503)) {
    const message = missing
      ? payment.errorUpdateCount < 5 ? 'booking.preparing' : 'booking.delayed'
      : 'booking.billingUnavailable'
    return <div className="deposit-panel">
      <p role="status">{t(message)}</p>
      <button className="text-action" type="button" disabled={payment.isFetching || checkout.isPending}
        onClick={() => { checkout.reset(); refresh(); void refetch() }}>{t('common.retry')}</button>
    </div>
  }
  if (payment.error) return <QueryError error={payment.error} retry={refetch} compact />
  if (!data) return <p className="stay-note" role="status">{t('common.loading')}</p>
  const open = data.status === 'WAITING' || data.status === 'PENDING'
  const expired = open && data.expiresAt * 1000 <= payment.dataUpdatedAt
  const failure = axios.isAxiosError(checkout.error) ? checkout.error.response?.status : undefined
  const refused = failure === 409 || failure === 403 || failure === 404
  const status = expired ? 'EXPIRED' : data.status
  function pay() {
    if (!data || data.expiresAt * 1000 <= Date.now()) {
      refresh()
      void refetch()
      return
    }
    checkout.mutate({ orderCode: data.orderCode, amount: data.amount }, {
      onSuccess: result => {
        if (result.status === 'PENDING' && result.checkoutUrl && result.expiresAt * 1000 > Date.now()
          && useAuthStore.getState().generation === generation) {
          window.location.assign(result.checkoutUrl)
        }
      },
    })
  }
  return (
    <div className="deposit-panel">
      <div className="deposit-info">
        {status !== 'PAID' && <div className="deposit-value">
          <span>{data.percent ? t('booking.depositPercent', { percent: data.percent }) : t('booking.deposit')}</span>
          <strong>{formatVnd(data.amount, i18n.language)}</strong>
        </div>}
        <p role="status" className={'deposit-state is-' + status}>{t(data.webhookPending ? 'booking.awaitingWebhook' : 'booking.payment.' + status)}</p>
        {status === 'PAID' && <p role="status">{t('booking.confirming')}</p>}
        {open && !expired && <p className="small-copy">{t('booking.deadline', {
          date: new Date(data.expiresAt * 1000).toLocaleString(i18n.language === 'vi' ? 'vi-VN' : 'en-GB'),
        })}</p>}
        {['EXPIRED', 'CANCELLED', 'FAILED'].includes(status) && <p>{t('booking.closed')}</p>}
      </div>
      <div className="deposit-actions">
        {open && !expired && !data.webhookPending && <>
          {data.paymentConfigured === false ? <p role="status">{t('booking.unconfigured')}</p>
            : !refused && <button type="button" className="button button-dark" disabled={checkout.isPending} onClick={pay}>
              {t(checkout.isPending ? 'auth.processing' : 'booking.pay')}<ArrowUpRight size={17} />
            </button>}
          {checkout.error && data.paymentConfigured !== false && <p className="field-error" role="alert">
            {t(failure === 503 ? 'booking.linkUnavailable' : refused ? 'booking.refused' : authErrors(checkout.error, 'payment').root)}
          </p>}
        </>}
        <button className="text-action" type="button" disabled={payment.isFetching || checkout.isPending}
          onClick={() => { checkout.reset(); refresh(); void refetch() }}>
          <RefreshCw size={15} />{t('admin.refresh')}
        </button>
      </div>
    </div>
  )
}
