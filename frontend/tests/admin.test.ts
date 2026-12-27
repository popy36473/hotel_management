import { expect, test } from 'vitest'
import { AccountMismatchError } from '../src/services/admin/userService'
import { authErrors } from '../src/utils/authForm'
import { afterLogin } from '../src/utils/authRoutes'
import { roomTypeForm } from '../src/utils/roomTypeForm'
import { canDelete, readUsers, sizes, userParams } from '../src/utils/userSearch'

test('URL filters round-trip literal email characters and valid server pagination', () => {
  for (const size of sizes) {
    const filter = { page: 4, size, sort: 'id,asc' as const, email: 'a+b_%@example.test', role: 'CUSTOMER' as const }
    expect(readUsers(new URLSearchParams(userParams(filter).toString()))).toEqual(filter)
  }
  expect(readUsers(new URLSearchParams('role=receptionist&email=+desk+'))).toMatchObject({ role: 'RECEPTIONIST', email: 'desk' })
})

test('the guest directory always requests customers, even with a different role in the URL', () => {
  for (const role of ['', 'ADMIN', 'RECEPTIONIST', 'CUSTOMER']) {
    const params = new URLSearchParams({ role, email: 'a+b', size: '5', page: '2', sort: 'id,asc' })
    const filters = readUsers(params, 'CUSTOMER')
    expect(filters).toEqual({ role: 'CUSTOMER', email: 'a+b', size: 5, page: 2, sort: 'id,asc' })
  }
  expect(readUsers(new URLSearchParams(), 'CUSTOMER').role).toBe('CUSTOMER')
})

test('out-of-range page offsets, unknown roles, sizes and sorts revert to supported defaults', () => {
  for (const page of ['-1', '0.9', 'Infinity', '214748365']) {
    expect(readUsers(new URLSearchParams('page=' + page + '&size=3&role=UNKNOWN&sort=email,asc')))
      .toEqual({ page: 0, size: 10, role: undefined, sort: 'id,desc', email: '' })
  }
})

test('only an administrator may delete a different customer or receptionist', () => {
  const admin = { id: 1, email: 'admin@example.test', role: 'ADMIN' } as const
  const customer = { id: 2, email: 'client@example.test', role: 'CUSTOMER' } as const
  expect(canDelete(admin, customer)).toBe(true)
  expect(canDelete(admin, { ...customer, role: 'RECEPTIONIST' })).toBe(true)
  expect(canDelete(admin, { ...customer, role: 'ADMIN' })).toBe(false)
  expect(canDelete(admin, { ...customer, id: 1 })).toBe(false)
  expect(canDelete(customer, { ...customer, id: 3 })).toBe(false)
  expect(canDelete(null, customer)).toBe(false)
})

test('only authorized roles return to a filtered administration page after login', () => {
  for (const target of ['/admin/users?role=CUSTOMER&page=2', '/admin/guests?email=client&page=1',
    '/admin/room-types?name=tan&page=1', '/admin/rooms?status=CLEANING', '/admin/revenue']) {
    expect(afterLogin('ADMIN', target)).toBe(target)
    expect(afterLogin('RECEPTIONIST', target)).toBe('/receptionist')
    expect(afterLogin('CUSTOMER', target)).toBe('/')
  }
  expect(afterLogin('ADMIN', '/admin/users/../other')).toBe('/admin')
  expect(afterLogin('ADMIN', '/admin/guests/other')).toBe('/admin')
  expect(afterLogin('ADMIN', '/admin/room-types/other')).toBe('/admin')
})

test('room type forms normalize names, allow empty notes and preserve exact BigDecimal prices', () => {
  const input = { name: ' căn hộ ', capacity: '3', pricePerNight: '625000', amenities: '', description: '' }
  expect(roomTypeForm.parse(input)).toEqual({
    name: 'CĂN HỘ', capacity: 3, pricePerNight: 625000, amenities: null, description: null,
  })
  const max = roomTypeForm.parse({
    ...input, name: 'a'.repeat(100), capacity: '2147483647', pricePerNight: '9999999999999999',
    amenities: 'a'.repeat(1000), description: 'd'.repeat(1000),
  })
  expect(max.pricePerNight).toBe('9999999999999999')
  expect(max.capacity).toBe(2147483647)
  for (const invalid of [
    { name: '  ' }, { name: 'a'.repeat(101) }, { name: 'ß'.repeat(51) },
    { amenities: 'a'.repeat(1001) }, { description: 'd'.repeat(1001) },
    { capacity: '2147483648' }, { pricePerNight: '10000000000000000' },
  ]) expect(roomTypeForm.safeParse({ ...input, ...invalid }).success).toBe(false)
  for (const value of ['', '0', '00', '-1', '1.5', '1e3', 'abc']) {
    expect(roomTypeForm.safeParse({ ...input, capacity: value }).success).toBe(false)
    expect(roomTypeForm.safeParse({ ...input, pricePerNight: value }).success).toBe(false)
  }
})

test('localized error mapping distinguishes account detail, inventory and form errors', () => {
  const response = (status: number, data = {}) => ({ isAxiosError: true, response: { status, data } })
  expect(authErrors(response(404), 'user').root).toBe('admin.missing')
  expect(authErrors(response(404), 'admin').root).toBe('auth.missing')
  expect(authErrors(response(400, { message: 'Vai trò không hợp lệ' }), 'admin').root).toBe('admin.invalidRole')
  const fields = authErrors(response(400, { errors: { email: 'Email không đúng định dạng' } }), 'createAccount')
  expect(fields).toEqual({ fields: { email: 'auth.emailFormat' }, root: '' })
  expect(authErrors(response(409), 'createAccount').fields.email).toBe('admin.duplicate')
  expect(authErrors(new AccountMismatchError(), 'user').root).toBe('admin.accountMismatch')
  expect(authErrors(response(409), 'roomType').fields.name).toBe('roomTypes.duplicate')
  const inUse = response(409, { message: 'Không thể xóa loại phòng đang được sử dụng' })
  expect(authErrors(inUse, 'admin').root).toBe('roomTypes.inUse')
  const invalidPrice = response(400, { errors: { pricePerNight: 'Giá phòng phải lớn hơn 0' } })
  expect(authErrors(invalidPrice, 'roomType').fields.pricePerNight).toBe('roomTypes.invalidPrice')
  for (const [status, key] of [[401, 'auth.expired'], [403, 'errors.restricted'], [409, 'auth.conflict'],
    [500, 'auth.system'], [503, 'auth.unavailable']] as const) {
    expect(authErrors(response(status, { message: 'internal stack trace' }), 'admin').root).toBe(key)
  }
})
