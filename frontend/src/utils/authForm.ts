import axios from 'axios'
import { z } from 'zod'
import { InvalidResponseError } from '../services/api/json'
import { AccountMismatchError } from '../services/admin/userService'
import { ResubmitRequired } from '../services/auth/session'
import type { ApiResponse } from '../types/api'

const required = z.string().refine((v) => v.trim().length > 0, 'auth.required')
const password = required.min(8, 'auth.length').max(64, 'auth.length')
export const loginSchema = z.object({
  email: z.string().trim().min(1, 'auth.required').max(255, 'auth.emailLength')
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u, 'auth.emailFormat'),
  password,
})
const match = { message: 'auth.mismatch', path: ['confirmPassword'] }
export const registerSchema = loginSchema.extend({ confirmPassword: required })
  .refine((v) => v.password === v.confirmPassword, match)
export const changeSchema = z.object({ oldPassword: required, newPassword: password, confirmPassword: required })
  .refine((v) => v.oldPassword !== v.newPassword, { message: 'auth.different', path: ['newPassword'] })
  .refine((v) => v.newPassword === v.confirmPassword, match)

const messages = new Map([
  ['Mật khẩu hiện tại không chính xác', 'auth.incorrect'],
  ['Mật khẩu mới phải khác mật khẩu hiện tại', 'auth.different'],
  ['Email đã tồn tại', 'auth.duplicate'],
  ['Không tìm thấy tài khoản', 'admin.missing'],
  ['Không tìm thấy phòng', 'inventory.missing'],
  ['Số phòng đã tồn tại', 'inventory.duplicate'],
  ['Số phòng tối đa 20 ký tự', 'inventory.numberLength'],
  ['Vui lòng nhập tầng', 'auth.required'],
  ['Tầng phải từ 1 trở lên', 'inventory.invalidFloor'],
  ['Vui lòng chọn loại phòng', 'inventory.chooseType'],
  ['Vui lòng chọn trạng thái phòng', 'auth.required'],
  ['Phòng đã ở trạng thái này', 'inventory.sameStatus'],
  ['Phòng có đơn đặt còn hiệu lực hoặc khách đang lưu trú', 'inventory.booked'],
  ['Phòng đang được giữ', 'inventory.held'],
  ['Không thể xác minh đơn đặt và lượt giữ phòng', 'inventory.unverified'],
  ['Không tìm thấy loại phòng', 'roomTypes.missing'],
  ['Không thể xóa loại phòng đang được sử dụng', 'roomTypes.inUse'],
  ['Tên loại phòng tối đa 100 ký tự', 'roomTypes.nameLength'],
  ['Sức chứa phải lớn hơn 0', 'roomTypes.invalidCapacity'],
  ['Giá phòng phải lớn hơn 0', 'roomTypes.invalidPrice'],
  ['Giá phòng phải là số nguyên VNĐ tối đa 16 chữ số', 'roomTypes.invalidPrice'],
  ['Tiện ích tối đa 1000 ký tự', 'roomTypes.textLength'],
  ['Mô tả tối đa 1000 ký tự', 'roomTypes.textLength'],
  ['Vai trò không hợp lệ', 'admin.invalidRole'],
  ['Tham số phân trang không hợp lệ', 'admin.invalidPage'],
  ['Chỉ hỗ trợ sắp xếp theo ID', 'admin.invalidSort'],
  ['ID tài khoản phải là số nguyên dương', 'admin.invalidId'],
  ['Email không đúng định dạng', 'auth.emailFormat'],
  ['Email không được quá 255 ký tự', 'auth.emailLength'],
  ['Mật khẩu phải có từ 8 đến 64 ký tự', 'auth.length'],
])

export function authErrors(error: unknown, action: 'login' | 'register' | 'change' | 'createAccount' | 'admin' | 'user' | 'roomType' | 'room' | 'payment') {
  const fields: Record<string, string> = {}
  if (error instanceof ResubmitRequired) return { root: 'auth.resubmit', fields }
  if (error instanceof AccountMismatchError) return { root: 'admin.accountMismatch', fields }
  if (error instanceof InvalidResponseError) return { root: 'errors.invalidResponse', fields }
  const response = axios.isAxiosError<ApiResponse<unknown>>(error) ? error.response : undefined
  const body = response?.data
  const status = response?.status
  const message = messages.get(body?.message ?? '')
  if (body?.errors && typeof body.errors === 'object') {
    const allowed = action === 'roomType' ? ['name', 'capacity', 'pricePerNight', 'amenities', 'description']
      : action === 'room' ? ['roomNumber', 'floor', 'roomType', 'description', 'status']
      : ['email', 'password', 'oldPassword', 'newPassword']
    for (const [field, value] of Object.entries(body.errors)) {
      if (!allowed.includes(field) || typeof value !== 'string') continue
      fields[field] = messages.get(value) ?? (value.endsWith('không được để trống') ? 'auth.required' : 'auth.invalid')
    }
  }
  if (message === 'auth.incorrect') fields.oldPassword = message
  if (message === 'auth.different') fields.newPassword = message
  if (action === 'register' && (message === 'auth.duplicate' || status === 409)) fields.email = 'auth.duplicate'
  if (action === 'createAccount' && (message === 'auth.duplicate' || status === 409)) fields.email = 'admin.duplicate'
  if (action === 'roomType' && status === 409) fields.name = 'roomTypes.duplicate'
  if (action === 'room' && message === 'inventory.duplicate') fields.roomNumber = message
  if (action === 'room' && message === 'roomTypes.missing') fields.roomType = message
  const codes: Record<number, string> = {
    400: 'auth.invalid', 401: action === 'login' ? 'auth.badLogin' : 'auth.expired',
    403: 'errors.restricted', 404: action === 'user' ? 'admin.missing' : 'auth.missing', 409: 'auth.conflict',
    500: 'auth.system', 503: 'auth.unavailable',
  }
  return { fields, root: Object.keys(fields).length ? '' : message ?? codes[status ?? 0] ?? 'errors.server' }
}
