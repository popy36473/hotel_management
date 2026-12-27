import { z } from 'zod'
import { client, getData, unwrap } from '../api/client'
import type { ApiResponse } from '../../types/api'
import { accountSchema, sessionSchema, type Credentials, type PasswordChange } from '../../types/auth'

async function submit<T>(path: string, schema: z.ZodType<T>, data?: object, method = 'post') {
  const result = await client.request<ApiResponse<unknown>>({ url: '/auth/' + path, data, method })
  return unwrap(result.data, schema)
}

export const authService = {
  login: ({ email, password }: Credentials) => submit('login', sessionSchema, { email, password }),
  register: ({ email, password }: Credentials) =>
    submit('register', z.object({ id: z.int().positive() }), { email, password }),
  refresh: (refreshToken: string) => submit('refresh', sessionSchema, { refreshToken }),
  me: (signal?: AbortSignal) => getData('/auth/me', accountSchema, signal),
  logout: () => submit('logout', z.null()),
  changePassword: ({ oldPassword, newPassword }: PasswordChange) =>
    submit('change-password', z.null(), { oldPassword, newPassword }, 'put'),
}
