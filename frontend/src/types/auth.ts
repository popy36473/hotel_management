import { z } from 'zod'

const role = z.enum(['CUSTOMER', 'ADMIN', 'RECEPTIONIST'])
export const accountSchema = z.object({ id: z.int().positive(), email: z.string().min(1), role })
export const sessionSchema = accountSchema.omit({ role: true }).extend({
  roles: z.tuple([role]),
  type: z.literal('Bearer'),
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
})
export type Account = z.infer<typeof accountSchema>
export type Role = Account['role']
export type Session = z.infer<typeof sessionSchema>
export interface Credentials { email: string; password: string }
export interface PasswordChange { oldPassword: string; newPassword: string }
