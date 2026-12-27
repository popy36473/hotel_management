import { z } from 'zod'
import { client, getData, unwrap } from '../api/client'
import { accountSchema, type Credentials, type Role } from '../../types/auth'
import { pageOf, type ApiResponse } from '../../types/api'
import type { UserSearch } from '../../utils/userSearch'

const userPage = pageOf(accountSchema)

export class AccountMismatchError extends Error {}

export const userService = {
  async list({ page, size, sort, email, role }: UserSearch, signal?: AbortSignal) {
    const result = await getData('/users', userPage, signal, { page, size, sort, email: email || undefined, role })
    if (role && result.content.some((user) => user.role !== role)) throw new AccountMismatchError()
    return result
  },

  async detail(id: number, signal?: AbortSignal, expectedRole?: Role) {
    const account = await getData(`/users/${id}`, accountSchema, signal)
    if (account.id !== id || (expectedRole && account.role !== expectedRole)) throw new AccountMismatchError()
    return account
  },

  async createReceptionist({ email, password }: Credentials) {
    const response = await client.post<ApiResponse<unknown>>('/users/receptionists', { email, password })
    return unwrap(response.data, z.object({ id: z.int().positive() }))
  },

  async remove(id: number) {
    const response = await client.delete<ApiResponse<unknown>>(`/users/${id}`)
    return unwrap(response.data, z.null())
  },
}
