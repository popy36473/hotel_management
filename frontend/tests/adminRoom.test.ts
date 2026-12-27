import { expect, test } from 'vitest'
import { inventoryParams, readInventory, roomForm } from '../src/utils/adminRoom'
import { authErrors } from '../src/utils/authForm'
import { roomStatusSchema } from '../src/types/room'

test('room filters keep literal room numbers, type names, status and server pagination', () => {
  for (const status of roomStatusSchema.options) {
    const filters = { page: 2, size: 5, sort: 'id,asc' as const, roomNumber: 'A+1', roomType: 'CĂN HỘ', status }
    expect(readInventory(new URLSearchParams(inventoryParams(filters).toString()))).toEqual(filters)
  }
  expect(readInventory(new URLSearchParams('page=-1&size=900&status=BOOKED&sort=bad')))
    .toEqual({ page: 0, size: 10, sort: 'id,desc', roomNumber: '', roomType: '', status: undefined })
})

test('room forms match the room DTO limits and accept only known statuses', () => {
  const input = { roomNumber: ' A-01 ', floor: '3', roomType: ' căn hộ ', description: ' ', status: 'ACTIVE' }
  expect(roomForm.parse(input)).toEqual({
    roomNumber: 'A-01', floor: 3, roomType: 'CĂN HỘ', description: null, status: 'ACTIVE',
  })
  expect(roomForm.safeParse({ ...input, floor: '2147483647', roomNumber: 'a'.repeat(20),
    roomType: 'b'.repeat(100), description: 'd'.repeat(1000) }).success).toBe(true)
  for (const invalid of [
    { roomNumber: ' ' }, { roomNumber: 'a'.repeat(21) }, { roomType: '' }, { roomType: 'b'.repeat(101) },
    { status: 'BOOKED' }, { description: 'd'.repeat(1001) },
    ...['', '0', '-1', '1.5', '2e1', '2147483648'].map((floor) => ({ floor })),
  ]) expect(roomForm.safeParse({ ...input, ...invalid }).success).toBe(false)
})

test('room number conflicts, status conflicts and failed usage checks have distinct messages', () => {
  const failure = (message: string, status = 409) => ({ isAxiosError: true, response: { status, data: { message } } })
  expect(authErrors(failure('Số phòng đã tồn tại'), 'room').fields.roomNumber).toBe('inventory.duplicate')
  expect(authErrors(failure('Phòng đã ở trạng thái này'), 'room').root).toBe('inventory.sameStatus')
  expect(authErrors(failure('Phòng đang được giữ'), 'admin').root).toBe('inventory.held')
  expect(authErrors(failure('Phòng có đơn đặt còn hiệu lực hoặc khách đang lưu trú'), 'admin').root).toBe('inventory.booked')
  expect(authErrors(failure('Không thể xác minh đơn đặt và lượt giữ phòng', 503), 'admin').root).toBe('inventory.unverified')
})
