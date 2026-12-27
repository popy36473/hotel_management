import type { Account, Role } from '../types/auth'
import { pageParams, readPage, type AdminPage } from './adminPaging'
export { sizes } from './adminPaging'

export const roles = ['ADMIN', 'RECEPTIONIST', 'CUSTOMER'] as const

export interface UserSearch extends AdminPage {
  email: string
  role?: Role
}

export function readUsers(params: URLSearchParams, fixedRole?: Role): UserSearch {
  const role = params.get('role')?.trim().toUpperCase()
  return {
    ...readPage(params),
    email: params.get('email')?.trim() ?? '',
    role: fixedRole ?? roles.find((value) => value === role),
  }
}

export function userParams(filters: UserSearch) {
  const { email, role } = filters
  const params = pageParams(filters)
  if (email.trim()) params.set('email', email.trim())
  if (role) params.set('role', role)
  return params
}

export function canDelete(actor: Account | null, account: Account) {
  return actor?.role === 'ADMIN' && actor.id !== account.id &&
    (account.role === 'CUSTOMER' || account.role === 'RECEPTIONIST')
}
