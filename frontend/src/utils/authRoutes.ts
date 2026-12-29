import type { Role } from '../types/auth'

export const landing: Record<Role, string> = {
  CUSTOMER: '/', ADMIN: '/admin', RECEPTIONIST: '/receptionist',
}

export function afterLogin(role: Role, from: unknown): string {
  if (typeof from === 'string') {
    const path = from.split(/[?#]/u)[0]
    if ((role === 'ADMIN' || role === 'RECEPTIONIST') && /^\/admin\/(?:bookings|invoices(?:\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})?)$/iu.test(path)) return path
    if (role === 'CUSTOMER' && /^\/bookings(?:\/(?:invoices|refunds|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}))?$/iu.test(path)) return path
    if (path === landing[role] || (role === 'ADMIN' && ['/admin/users', '/admin/guests', '/admin/room-types', '/admin/rooms', '/admin/revenue', '/admin/reconciliation'].includes(path))
      || path === '/account' || path === '/account/change-password'
      || /^\/rooms(?:\/[1-9]\d*)?$/u.test(path)) return from
  }
  return landing[role]
}
