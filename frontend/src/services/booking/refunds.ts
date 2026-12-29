import { z } from 'zod'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '../../stores/authStore'
import type { ApiResponse } from '../../types/api'
import { client, getData, unwrap } from '../api/client'

// Local snapshot of transfer-enabled bank BINs from api.vietqr.io/v2/banks.
// No recipient information is sent to a QR provider.
export const banks: Record<string,string> = {
  '970436':'Vietcombank', '970418':'BIDV', '970415':'VietinBank', '970405':'Agribank',
  '970422':'MBBank', '970407':'Techcombank', '970416':'ACB', '970432':'VPBank',
  '970423':'TPBank', '970403':'Sacombank', '970437':'HDBank', '970441':'VIB',
  '970443':'SHB', '970431':'Eximbank', '970426':'MSB', '970448':'OCB',
  '970454':'VietCapitalBank', '970429':'SCB', '546034':'CAKE', '546035':'Ubank',
  '963388':'Timo', '970400':'SaigonBank', '970409':'BacABank', '970412':'PVcomBank',
  '970414':'MBV', '970419':'NCB', '970424':'ShinhanBank', '970425':'ABBANK',
  '970427':'VietABank', '970428':'NamABank', '970430':'PGBank', '970433':'VietBank',
  '970438':'BaoVietBank', '970440':'SeABank', '970446':'COOPBANK', '970449':'LPBank',
  '970452':'KienLongBank', '668888':'KBank', '970434':'IndovinaBank', '970444':'CBBank',
  '422589':'CIMB', '970457':'Woori', '970462':'KookminHN', '970463':'KookminHCM',
}
const amount = z.union([z.int(),z.bigint()]).transform(BigInt)
const notice = z.object({
  bookingId: z.uuid(), amount, revision: z.string(), suffix: z.string().nullish(),
  status: z.enum(['missing','ready','processing','done']),
})
export type Notice = z.output<typeof notice>
export const account = z.object({
  bank: z.string().regex(/^\d{6}$/u).refine(bin => !!banks[bin]),
  number: z.string().regex(/^\d{4,19}$/u),
  holder: z.string().trim().min(2).max(80).regex(/^[\p{L}\p{M} .'-]+$/u).regex(/\p{L}/u),
})
const recipient = z.object({ account, revision: z.uuid(), amount })
export type Recipient = z.output<typeof recipient>
const url = '/invoices/refunds'
export function useRefunds() {
  const generation = useAuthStore(s => s.generation)
  const customer = useAuthStore(s => s.user?.role === 'CUSTOMER')
  return useQuery({
    queryKey: ['refunds',generation], enabled: customer, retry: false, gcTime: 0,
    staleTime: 0, refetchInterval: 60000,
    queryFn: ({signal}) => getData(url,notice.array(),signal),
  })
}

export async function saveRefund(item: Notice, details: Recipient['account'], generation: number) {
  const { data } = await client.put<ApiResponse<unknown>>(url + '/' + item.bookingId,
    { account: details, revision: item.revision, confirmed: true }, { hotelSession: generation })
  unwrap(data,z.nullish(z.null()))
}

export async function claimRefund(id: string, generation: number) {
  const { data } = await client.post<ApiResponse<unknown>>(url + '/' + id + '/claim',
    undefined, { hotelSession: generation })
  return unwrap(data,recipient)
}

export async function releaseRefund(id: string, revision: string, generation: number) {
  const { data } = await client.post<ApiResponse<unknown>>(url + '/' + id + '/release',
    undefined, { params: {revision}, hotelSession: generation })
  unwrap(data,z.nullish(z.null()))
}
