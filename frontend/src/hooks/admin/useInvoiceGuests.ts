import { useQueries, useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { bookingService } from '../../services/booking/bookingService'
import type { InvoiceRow } from '../../services/admin/invoiceService'
import { userService } from '../../services/admin/userService'
import { useAuthStore } from '../../stores/authStore'

export interface InvoiceGuest {
  id: number
  name?: string
  phone?: string
  email?: string
  loading: boolean
  error?: 'billing.contactApiMissing' | 'billing.contactError'
}

export function useInvoiceGuests(rows: InvoiceRow[]) {
  const generation = useAuthStore(s => s.generation)
  const role = useAuthStore(s => s.user?.role)
  const stays = rows.map(({ booking: { id, customer } }) => ({ id, customer }))
  const contacts = useQuery({
    queryKey: ['invoice-guests', generation, stays],
    queryFn: ({ signal }) => bookingService.guestContacts(stays, signal),
    enabled: stays.length > 0 && (role === 'ADMIN' || role === 'RECEPTIONIST'),
    staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: true,
  })
  // Identity only allows admins to read another account's email.
  const ids = role === 'ADMIN' ? [...new Set(stays.map(b => b.customer))] : []
  const accounts = useQueries({
    queries: ids.map(id => ({
      queryKey: ['bill-customer', generation, id],
      queryFn: ({ signal }: { signal: AbortSignal }) => userService.detail(id, signal, 'CUSTOMER'),
      gcTime: 0, retry: false,
    })),
  })
  const profiles = new Map(contacts.data?.map(p => [p.id, p]))
  const emails = new Map(accounts.map((account, index) => [ids[index], account.data?.email]))

  return {
    busy: contacts.isFetching || accounts.some(account => account.isFetching),
    refresh() {
      if (stays.length) void contacts.refetch()
      accounts.forEach(account => { void account.refetch() })
    },
    customer(id: number): InvoiceGuest {
      const profile = profiles.get(id)
      return {
        id, name: profile?.full_name?.trim(), phone: profile?.phone?.trim(), email: emails.get(id),
        loading: contacts.isLoading,
        error: !contacts.isError ? undefined : axios.isAxiosError(contacts.error) && contacts.error.response?.status === 404
          ? 'billing.contactApiMissing' : 'billing.contactError',
      }
    },
  }
}
