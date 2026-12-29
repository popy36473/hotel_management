import axios from 'axios'
import type { QueryClient } from '@tanstack/react-query'
import { acceptSession, clearSession, useAuthStore } from '../../stores/authStore'
import { client } from '../api/client'
import { authService } from './authService'

declare module 'axios' {
  interface AxiosRequestConfig {
    adminRoomInventory?: boolean
    hotelSession?: number
    replayed?: boolean
  }
}

const current = useAuthStore.getState
let pending: { generation: number; promise: Promise<void> } | undefined

// The server consumes the refresh token. Concurrent 401s must share a single rotation.
function rotate() {
  const { generation, refreshToken, user } = current()
  if (pending?.generation === generation) return pending.promise
  if (!refreshToken) throw new Error('Missing session')
  const promise = authService.refresh(refreshToken).then((session) => {
    if (current().generation !== generation) throw new Error('Session changed')
    if (user && session.id !== user.id) throw new Error('Account changed')
    acceptSession(session, false)
  }).catch((error: unknown) => {
    if (current().generation === generation && !current().signingOut) {
      const status = axios.isAxiosError(error) && error.response?.status
      clearSession(status === 401 || status === 403 ? 'expired' : 'restoreFailed')
    }
    throw error
  }).finally(() => {
    if (pending?.generation === generation) pending = undefined
  })
  pending = { generation, promise }
  return promise
}

export class ResubmitRequired extends Error {}

export function installAuth(queries: QueryClient) {
  const unsubscribe = useAuthStore.subscribe((next, previous) => {
    if (next.generation !== previous.generation) {
      queries.removeQueries({ predicate: ({ queryKey }) => !['rooms', 'room-types'].includes(String(queryKey[0])) })
      queries.getMutationCache().clear()
    }
  })

  const request = client.interceptors.request.use(async (config) => {
    const protectedApi = ['/auth/me', '/auth/logout', '/auth/change-password', '/availability/search', '/guests/me']
    const path = config.url ?? ''
    const inventoryRead = config.method === 'get' && config.adminRoomInventory && /^\/rooms(?:\/[1-9]\d*)?$/u.test(path)
    const inventoryWrite = (config.method === 'post' && ['/room-types', '/rooms'].includes(path))
      || ((config.method === 'put' || config.method === 'delete') && /^\/(?:room-types|rooms)\/[1-9]\d*$/u.test(path))
      || (config.method === 'patch' && /^\/rooms\/[1-9]\d*\/status$/u.test(path))
    const needsAuth = protectedApi.includes(path) || /^\/users(?:\/(?:receptionists|[1-9]\d*))?$/u.test(path)
      || /^\/bookings(?:\/[\da-f-]{36})?$/iu.test(path)
      || (config.method === 'get' && ['/bookings/guest-contacts', '/bookings/desk-stays'].includes(path))
      || (config.method === 'post' && /^\/bookings\/[\da-f-]{36}\/cancel$/iu.test(path))
      || (config.method === 'get' && ['/invoices/reconciliation','/invoices/refunds'].includes(path))
      || (config.method === 'put' && /^\/invoices\/refunds\/[\da-f-]{36}$/iu.test(path))
      || (config.method === 'post' && /^\/invoices\/refunds\/[\da-f-]{36}\/(?:claim|release)$/iu.test(path))
      || /^\/invoices\/reconciliation\/[\da-f-]{36}\/(?:DEPOSIT|(?:EXCESS|EXTRA|REVIEW|LINK)-\d+)\/(?:payos|resolve)$/iu.test(path)
      || (config.method === 'get' && /^\/(?:(?:bookings|rooms|invoices)\/analytics\/summary|bookings\/analytics\/(?:availability|today))$/u.test(path))
      || (config.method === 'put' && /^\/invoices\/booking\/[\da-f-]{36}\/items\/[\da-f-]{36}$/iu.test(path))
      || /^\/invoices\/booking\/[\da-f-]{36}(?:\/(?:items|balance|payments(?:\/(?:cash|payos|status))?))?$/iu.test(path)
      || /^\/bookings\/[\da-f-]{36}\/check-(?:in|out)$/iu.test(path)
      || (config.method === 'post' && /^\/bookings\/[\da-f-]{36}\/check-out-debt$/iu.test(path))
      || (config.method === 'post' && /^\/invoices\/reconciliation\/[\da-f-]{36}\/orders\/\d+\/refresh$/iu.test(path))
      || /^\/payments\/bookings\/[\da-f-]{36}(?:\/link)?$/iu.test(path)
      || inventoryWrite || inventoryRead
    if (config.baseURL !== '/api' || !needsAuth) {
      config.headers.delete('Authorization')
      return config
    }
    const generation = config.hotelSession ?? current().generation
    if (pending?.generation === generation) await pending.promise
    if (generation !== current().generation) throw new axios.CanceledError()
    const { accessToken } = current()
    if (accessToken) {
      config.headers.set('Authorization', 'Bearer ' + accessToken)
      config.hotelSession = generation
    }
    return config
  })

  const response = client.interceptors.response.use(undefined, async (error: unknown) => {
    if (!axios.isAxiosError(error) || error.response?.status !== 401) throw error
    const config = error.config
    const { generation, accessToken, initializing, signingOut } = current()
    if (!config || config.hotelSession !== generation || initializing) throw error
    const latest = config.headers.get('Authorization') === 'Bearer ' + accessToken
    if (config.replayed) {
      if (latest && !signingOut) clearSession('expired')
      throw error
    }
    // A delayed 401 for the previous token can use the already rotated token.
    if (latest) await rotate()
    if (generation !== current().generation) throw error
    if (config.method !== 'get' && config.url !== '/auth/logout') throw new ResubmitRequired()
    return client.request({ ...config, replayed: true })
  })

  return () => {
    unsubscribe()
    client.interceptors.request.eject(request)
    client.interceptors.response.eject(response)
  }
}

export async function fetchAccount(signal?: AbortSignal) {
  const { generation, user } = current()
  const account = await authService.me(signal)
  if (generation !== current().generation || signal?.aborted) throw new axios.CanceledError()
  if (user?.id !== account.id) {
    clearSession('expired')
    throw new Error('Account changed')
  }
  useAuthStore.setState({ user: account, initializing: false })
  return account
}

export async function restoreSession(queries: QueryClient) {
  const { generation, initializing } = current()
  if (!initializing) return
  try {
    await rotate()
    const account = await fetchAccount()
    queries.setQueryData(['account', generation], account)
  } catch (error) {
    if (generation === current().generation) {
      const status = axios.isAxiosError(error) && error.response?.status
      clearSession(status === 401 || status === 403 || status === 404 ? 'expired' : 'restoreFailed')
    }
  }
}
