import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '../../stores/authStore'
import { analyticsService } from '../../services/admin/analyticsService'
import type { Period } from '../../utils/analyticsDates'
import { dashboardData } from '../../utils/analytics'

export function useAnalytics(period: Period, today: string, revenueOnly = false) {
  const generation = useAuthStore(s => s.generation)
  const admin = useAuthStore(s => s.user?.role === 'ADMIN')
  const key = ['admin-analytics', generation, today]
  const options = { enabled: admin && !revenueOnly, retry: false, gcTime: 0, staleTime: 0, refetchOnWindowFocus: true }
  const bookings = useQuery({
    ...options, queryKey: [...key, 'bookings', period],
    queryFn: ({ signal }) => analyticsService.bookings(period, signal),
  })
  const inventory = useQuery({
    ...options, queryKey: [...key, 'inventory', period],
    queryFn: ({ signal }) => analyticsService.inventory(period, signal),
  })
  const billing = useQuery({
    ...options, enabled: admin, queryKey: [...key, 'billing', period],
    queryFn: ({ signal }) => analyticsService.billing(period, signal),
  })
  const desk = useQuery({
    ...options, queryKey: [...key, 'desk'], queryFn: ({ signal }) => analyticsService.desk(signal),
  })
  const rooms = useQuery({
    ...options, queryKey: [...key, 'rooms'], queryFn: ({ signal }) => analyticsService.availability(signal),
  })
  const sources = { bookings, inventory, billing, desk, rooms }
  const active = Object.entries(sources).filter(([, query]) => query.isEnabled)
  const queries = active.map(([, query]) => query)
  const data = dashboardData(period, bookings.error ? undefined : bookings.data,
    inventory.error ? undefined : inventory.data, billing.error ? undefined : billing.data)
  return {
    ...sources, ...data,
    failures: active.filter(([, query]) => query.error).map(([name]) => name),
    lastUpdate: Math.max(0, ...queries.map(q => q.dataUpdatedAt)),
    busy: queries.some(q => q.isFetching),
    refresh: () => queries.forEach(q => { if (!q.isFetching) void q.refetch() }),
  }
}

export type Analytics = ReturnType<typeof useAnalytics>
