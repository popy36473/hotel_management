import { expect, type Page } from './browser'
import type { Account, Role } from '../../src/types/auth'

// Isolate every request in admin tests, including POST and DELETE, from the local Gateway.
export async function adminApi(page: Page, role: Role = 'ADMIN') {
  const actor = { id: 10, email: 'operator@example.test', role }
  const users: Account[] = Array.from({ length: 11 }, (_, index) => {
    const id = index + 1
    if (id === actor.id) return actor
    return { id, email: `person${id}@example.test`,
      role: id === 2 ? 'ADMIN' : [4, 11].includes(id) ? 'RECEPTIONIST' : 'CUSTOMER' }
  })
  const types = ['STANDARD', 'SUPERIOR', 'DELUXE', 'FAMILY', 'SUITE'].map((name, i) => ({
    name, id: i + 1, capacity: 2, pricePerNight: 500000 + i * 200000, createdAt: '', updatedAt: '',
  }))
  const state = { users, calls: [] as URL[], deleted: [] as number[], created: 0, fail: '', rotations: 0 }
  await page.route('https://images.unsplash.com/**', (route) => route.abort())
  // Vite also serves source modules under /src/services/api/ in development.
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const { pathname: path, searchParams: params } = url
    state.calls.push(url)
    const send = (data: unknown, status = 200, message = '') =>
      route.fulfill({ status, json: { success: status < 300, data, status: status < 300 ? 'OK' : 'ERROR', message, errors: null } })
    const pageOf = (rows: unknown[]) => {
      const current = Number(params.get('page'))
      const size = Number(params.get('size'))
      const totalPages = Math.ceil(rows.length / size)
      return send({ page: current, size, totalPages, totalElements: rows.length, last: current + 1 >= totalPages,
        content: rows.slice(current * size, (current + 1) * size) })
    }
    if (path === '/api/auth/login' || path === '/api/auth/refresh') {
      if (path.endsWith('refresh')) state.rotations++
      return send({ id: actor.id, email: actor.email, roles: [role], type: 'Bearer',
        accessToken: 'test-access-' + state.rotations, refreshToken: 'test-refresh-' + state.rotations })
    }
    if (path === '/api/room-types') return pageOf(types)
    expect(request.headers().authorization).toBe('Bearer test-access-' + state.rotations)
    if (role === 'CUSTOMER' && path === '/api/invoices/refunds' && request.method() === 'GET') return send([])
    if (path === '/api/auth/me') return send(actor)
    if (path === '/api/auth/logout') return send(null)
    expect(role).toBe('ADMIN')
    if (state.fail === path) return send(null, path.startsWith('/api/users/') ? 404 : 503)
    if (path === '/api/rooms') {
      expect(params.get('size')).toBe('1')
      const rooms = ['ACTIVE', 'ACTIVE', 'MAINTENANCE'].map((status, i) => ({
        ...types[0], id: i + 1, status, floor: 1, roomNumber: String(100 + i), roomType: types[0].name, roomTypeId: 1,
      }))
      return pageOf(rooms.filter((room) => !params.has('status') || room.status === params.get('status')))
    }
    if (path === '/api/users') {
      const email = (params.get('email') || '').toLowerCase()
      const filtered = users.filter((u) => (!params.has('role') || u.role === params.get('role')) && u.email.includes(email))
      return pageOf(params.get('sort') === 'id,asc' ? filtered : filtered.reverse())
    }
    if (path === '/api/users/receptionists' && request.method() === 'POST') {
      state.created++
      const body = request.postDataJSON()
      expect(Object.keys(body).sort()).toEqual(['email', 'password'])
      if (users.some((u) => u.email === body.email)) return send(null, 409, 'Email đã tồn tại')
      const id = users.length + 1
      users.push({ id, email: body.email, role: 'RECEPTIONIST' })
      return send({ id }, 201)
    }
    const id = Number(path.split('/').at(-1))
    const user = users.find((u) => u.id === id)
    if (!user || path !== '/api/users/' + id) return send(null, 404)
    if (request.method() === 'DELETE') {
      expect(user.role).not.toBe('ADMIN')
      state.deleted.push(id)
      users.splice(users.indexOf(user), 1)
      return send(null)
    }
    return send({ ...user, passwordHash: 'never-render-this', accessToken: 'private-data' })
  })
  return state
}

export async function signIn(page: Page, path = '/login') {
  await page.goto(path)
  await page.waitForURL('**/login')
  await page.locator('[name=email]').fill('operator@example.test')
  await page.locator('[name=password]').fill('test-only')
  await page.locator('[name=password]').press('Enter')
}
