import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios'
import { QueryClient } from '@tanstack/react-query'
import { client } from '../src/services/api/client'
import { authService } from '../src/services/auth/authService'
import { userService } from '../src/services/admin/userService'
import { bookingService, deposit } from '../src/services/booking/bookingService'
import { guestService } from '../src/services/guest/guestService'
import { InvalidResponseError } from '../src/services/api/json'
import { roomTypeService } from '../src/services/roomType/roomTypeService'
import { roomService } from '../src/services/room/roomService'
import { installAuth, ResubmitRequired, restoreSession } from '../src/services/auth/session'
import { acceptSession, clearSession, useAuthStore } from '../src/stores/authStore'
import { afterLogin } from '../src/utils/authRoutes'
import { changeSchema, loginSchema, registerSchema } from '../src/utils/authForm'
import { readRefreshToken } from '../src/utils/token'

const account = { id: 7, email: 'guest@example.test', role: 'CUSTOMER' as const }
const session = { ...account, roles: [account.role] as [typeof account.role], type: 'Bearer' as const,
  accessToken: 'before', refreshToken: 'original' }
const rotated = { ...session, accessToken: 'after', refreshToken: 'rotated' }
const original = client.defaults.adapter
const cache = new QueryClient()
let uninstall: () => void
function result(config: InternalAxiosRequestConfig, data: unknown, status = 200) {
  const response = { config, status, statusText: '', headers: new AxiosHeaders(), data: { success: status === 200, data } }
  if (status !== 200) throw new AxiosError('failure', undefined, config, undefined, response)
  return response
}

beforeEach(() => {
  const items = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    setItem: (k: string, v: string) => items.set(k, v),
    removeItem: (k: string) => items.delete(k), getItem: (k: string) => items.get(k),
  })
  uninstall = installAuth(cache)
  acceptSession(session, true)
})
afterEach(() => {
  clearSession()
  uninstall()
  vi.unstubAllGlobals()
  cache.clear()
  client.defaults.adapter = original
})

test('validates the backend limits, matching confirmation and new password', () => {
  const input = { email: account.email, password: 'test-pass' }
  for (const email of ['', 'invalid', 'a'.repeat(252) + '@b.co']) {
    expect(loginSchema.safeParse({ ...input, email }).success).toBe(false)
  }
  for (const password of ['1234567', ' '.repeat(8), 'x'.repeat(65)]) {
    expect(registerSchema.safeParse({ ...input, password, confirmPassword: password }).success).toBe(false)
  }
  expect(registerSchema.safeParse({ ...input, confirmPassword: 'x' }).success).toBe(false)
  expect(changeSchema.safeParse({ oldPassword: 'test-pass', newPassword: 'test-pass', confirmPassword: 'test-pass' }).success).toBe(false)
})

test('return paths allow only known areas and authorized roles', () => {
  for (const path of ['//example.com', 'https://example.com', '/\\example.org', '/admin', '/receptionist', '/rooms/../admin', '/login']) {
    expect(afterLogin('CUSTOMER', path)).toBe('/')
  }
  expect(afterLogin('ADMIN', '/receptionist')).toBe('/admin')
  expect(afterLogin('RECEPTIONIST', null)).toBe('/receptionist')
  expect(afterLogin('CUSTOMER', '/rooms/1?capacity=2')).toBe('/rooms/1?capacity=2')
})

test('checkout can only return to the customer booking path and cannot choose an arbitrary host', () => {
  const id = 'd30f27d6-0131-49bb-8226-8c318a72e71f'
  const path = '/bookings/' + id
  expect(afterLogin('CUSTOMER', path + '?code=00&status=PAID')).toBe(path)
  expect(afterLogin('ADMIN', path)).toBe('/admin')
  const data = { bookingId: id, orderCode: 120, amount: 2000, expiresAt: 1900000000, status: 'PENDING' }
  for (const checkoutUrl of ['http://pay.payos.vn/web/a', 'https://pay.payos.vn.example.org/', 'javascript:alert(1)']) {
    expect(deposit.safeParse({ ...data, checkoutUrl }).success).toBe(false)
  }
})

test('rejects mismatched guest and booking responses and never submits for a changed session', async () => {
  const { generation } = useAuthStore.getState()
  const stay = { arrival: '2099-04-10', departure: '2099-04-12', capacity: 2 }
  const send = vi.fn(async (config: InternalAxiosRequestConfig) => {
    expect(config.headers.get('Authorization')).toBe('Bearer before')
    if (config.url === '/guests/me') return result(config, { id: 8, full_name: 'Other', phone: null })
    return result(config, {
      ...stay, id: 'd30f27d6-0131-49bb-8226-8c318a72e71f', room_id: 99, customer: 7, total: 100000,
      created: '2026-01-01', state: 'PENDING',
    })
  })
  client.defaults.adapter = send
  await expect(guestService.current(7, new AbortController().signal)).rejects.toBeInstanceOf(InvalidResponseError)
  const submit = () => bookingService.create(7, 1, stay, 'same-key', generation)
  await expect(submit()).rejects.toBeInstanceOf(InvalidResponseError)
  clearSession()
  await expect(submit()).rejects.toMatchObject({ code: 'ERR_CANCELED' })
  expect(send).toHaveBeenCalledTimes(2)
})

test('deposit link creation sends no amount and never automatically replays on a 401', async () => {
  const id = 'd30f27d6-0131-49bb-8226-8c318a72e71f'
  const calls: string[] = []
  client.defaults.adapter = async (config) => {
    calls.push(config.url!)
    if (config.url === '/auth/refresh') return result(config, rotated)
    expect(config.headers.get('Authorization')).toBe('Bearer before')
    expect(config.data).toBeUndefined()
    return result(config, null, 401)
  }
  await expect(bookingService.link(id, 120, 2000n)).rejects.toBeInstanceOf(ResubmitRequired)
  expect(calls).toEqual(['/payments/bookings/' + id + '/link', '/auth/refresh'])
})

test('concurrent and delayed 401s share a rotation and replay with the new token', async () => {
  let rotations = 0
  let reads = 0
  client.defaults.adapter = async (config) => {
    if (config.url === '/auth/refresh') {
      rotations++
      expect(config.headers.has('Authorization')).toBe(false)
      expect(JSON.parse(config.data)).toEqual({ refreshToken: 'original' })
      await new Promise((resolve) => setTimeout(resolve, 5))
      return result(config, rotated)
    }
    reads++
    if (config.headers.get('Authorization') === 'Bearer before') {
      if (reads === 3) await new Promise((resolve) => setTimeout(resolve, 25))
      return result(config, null, 401)
    }
    expect(config.headers.get('Authorization')).toBe('Bearer after')
    return result(config, account)
  }
  await Promise.all([authService.me(), authService.me(), authService.me()])
  expect(rotations).toBe(1)
  expect(reads).toBe(6)
  expect(readRefreshToken()).toBe('rotated')
})

test('login, register, refresh and anonymous room browsing never send a stale bearer', async () => {
  const requests: string[] = []
  client.defaults.adapter = async (config) => {
    requests.push(config.url!)
    expect(config.headers.has('Authorization')).toBe(false)
    return result(config, null, 401)
  }
  const input = { email: account.email, password: 'test-pass' }
  for (const send of [() => authService.login(input), () => authService.register(input),
    () => authService.refresh('x'), () => client.get('/rooms'), () => roomService.detail(1),
    () => roomTypeService.page({ page: 0, size: 10, sort: 'id,desc', name: '' }),
    () => roomTypeService.detail(2)]) {
    await expect(send()).rejects.toBeInstanceOf(AxiosError)
  }
  expect(requests).toEqual(['/auth/login', '/auth/register', '/auth/refresh', '/rooms', '/rooms/1', '/room-types', '/room-types/2'])
})

test('403 does not refresh and does not sign out the user', async () => {
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => result(config, null, 403))
  client.defaults.adapter = adapter
  await expect(authService.me()).rejects.toBeInstanceOf(AxiosError)
  expect(adapter).toHaveBeenCalledTimes(1)
  expect(useAuthStore.getState().user).toEqual(account)
})

test('no automatic password resubmission after a 401', async () => {
  const paths: string[] = []
  client.defaults.adapter = async (config) => {
    paths.push(config.url!)
    return config.url === '/auth/refresh' ? result(config, rotated) : result(config, null, 401)
  }
  await expect(authService.changePassword({ oldPassword: 'previous', newPassword: 'different' }))
    .rejects.toBeInstanceOf(ResubmitRequired)
  expect(paths).toEqual(['/auth/change-password', '/auth/refresh'])
})

test.each([true, false])('expired session clears tab storage and cache, refresh rejected = %s', async (reject) => {
  let requests = 0
  cache.setQueryData(['account'], account)
  cache.setQueryData(['availability'], [])
  cache.setQueryData(['admin-users', 1, 'list'], [account])
  cache.setQueryData(['admin-rooms', 1, true], 5)
  client.defaults.adapter = async (config) => {
    requests++
    if (!reject && config.url === '/auth/refresh') return result(config, rotated)
    return result(config, null, 401)
  }
  await expect(authService.me()).rejects.toBeInstanceOf(AxiosError)
  expect(requests).toBe(reject ? 2 : 3)
  expect(useAuthStore.getState().user).toBeNull()
  expect(readRefreshToken()).toBeNull()
  expect(cache.getQueryCache().getAll()).toHaveLength(0)
})

test.each(['create', 'delete'])('an admin %s requires confirmation after refreshing a 401', async (operation) => {
  acceptSession({ ...session, roles: ['ADMIN'] }, true)
  const requests: string[] = []
  client.defaults.adapter = async (config) => {
    requests.push(config.url!)
    if (config.url === '/auth/refresh') return result(config, { ...rotated, roles: ['ADMIN'] })
    expect(config.headers.get('Authorization')).toBe('Bearer before')
    return result(config, null, 401)
  }
  const request = operation === 'create'
    ? userService.createReceptionist({ email: 'desk@example.test', password: 'test-only' })
    : userService.remove(12)
  await expect(request).rejects.toBeInstanceOf(ResubmitRequired)
  expect(requests).toEqual([operation === 'create' ? '/users/receptionists' : '/users/12', '/auth/refresh'])
})

test.each(['post', 'put', 'delete'])('room type %s sends a bearer and never replays a write after a 401', async (method) => {
  acceptSession({ ...session, roles: ['ADMIN'] }, true)
  const calls: string[] = []
  client.defaults.adapter = async (config) => {
    calls.push(config.method + ' ' + config.url)
    if (config.url === '/auth/refresh') return result(config, { ...rotated, roles: ['ADMIN'] })
    expect(config.headers.get('Authorization')).toBe('Bearer before')
    return result(config, null, 401)
  }
  const input = { name: 'STUDIO', capacity: 3, pricePerNight: 500000, amenities: null, description: null }
  const request = method === 'post' ? roomTypeService.create(input)
    : method === 'put' ? roomTypeService.update(3, input) : roomTypeService.remove(3)
  await expect(request).rejects.toBeInstanceOf(ResubmitRequired)
  expect(calls).toEqual([method + (method === 'post' ? ' /room-types' : ' /room-types/3'), 'post /auth/refresh'])
})

test('inventory reads retry with the rotated bearer and room writes require a new confirmation', async () => {
  acceptSession({ ...session, roles: ['ADMIN'] }, true)
  const writes: string[] = []
  const reads: string[] = []
  client.defaults.adapter = async (config) => {
    if (config.url === '/auth/refresh') return result(config, { ...rotated, roles: ['ADMIN'] })
    if (config.method === 'get') {
      reads.push(config.url!)
      if (config.headers.get('Authorization') === 'Bearer before') return result(config, null, 401)
      expect(config.headers.get('Authorization')).toBe('Bearer after')
      return result(config, null, 404)
    }
    expect(config.headers.get('Authorization')).toBe('Bearer after')
    writes.push(config.method + ' ' + config.url)
    return result(config, null, 401)
  }
  await expect(roomService.inventoryDetail(8)).rejects.toHaveProperty('response.status', 404)
  await expect(roomService.inventory({ page: 0, size: 10, sort: 'id,desc', roomNumber: '', roomType: '' }))
    .rejects.toHaveProperty('response.status', 404)
  expect(reads).toEqual(['/rooms/8', '/rooms/8', '/rooms'])
  const input = { roomNumber: '201', floor: 2, roomType: 'FAMILY', description: null }
  for (const send of [() => roomService.create(input), () => roomService.update(8, input),
    () => roomService.changeStatus(8, 'CLEANING'), () => roomService.remove(8)]) {
    await expect(send()).rejects.toBeInstanceOf(ResubmitRequired)
  }
  expect(writes).toEqual(['post /rooms', 'put /rooms/8', 'patch /rooms/8/status', 'delete /rooms/8'])
})

test('a stale refresh cannot restore an ended session', async () => {
  client.defaults.adapter = async (config) => {
    if (config.url !== '/auth/refresh') return result(config, null, 401)
    clearSession()
    return result(config, rotated)
  }
  await expect(authService.me()).rejects.toThrow()
  expect(readRefreshToken()).toBeNull()
  expect(useAuthStore.getState().user).toBeNull()
})

test('restore verifies the rotated token with me before releasing the route guard', async () => {
  useAuthStore.setState({ initializing: true, user: null, accessToken: null })
  const paths: string[] = []
  client.defaults.adapter = async (config) => {
    expect(useAuthStore.getState().initializing).toBe(true)
    paths.push(config.url!)
    return result(config, config.url === '/auth/refresh' ? rotated : account)
  }
  await restoreSession(cache)
  expect(paths).toEqual(['/auth/refresh', '/auth/me'])
  expect(useAuthStore.getState().initializing).toBe(false)
  expect(useAuthStore.getState().user).toEqual(account)
})
