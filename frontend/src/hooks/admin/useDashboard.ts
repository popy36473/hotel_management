import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import type { Analytics } from './useAnalytics'
import { useAuthStore } from '../../stores/authStore'
import { roomService } from '../../services/room/roomService'
import { roomTypeService } from '../../services/roomType/roomTypeService'
import { useUserCount, useUsers } from './useUsers'

function useInventory(active: boolean, enabled: boolean) {
  const generation = useAuthStore((state) => state.generation)
  return useQuery({
    queryKey: ['admin-rooms', generation, active],
    enabled,
    queryFn: ({ signal }) => roomService.inventoryCount(active, signal),
  })
}

export function useDashboard(inventory: Analytics['inventory']) {
  const administrators = useUserCount('ADMIN')
  const customers = useUserCount('CUSTOMER')
  const receptionists = useUserCount('RECEPTIONIST')
  // Before Hotel is upgraded, the previous inventory cards still have a paged API.
  const legacy = axios.isAxiosError(inventory.error) && inventory.error.response?.status === 404
  const roomCount = useInventory(false, legacy)
  const activeCount = useInventory(true, legacy)
  const rooms = legacy ? roomCount : { ...inventory, data: inventory.data?.total }
  const active = legacy ? activeCount : { ...inventory, data: inventory.data?.active }
  const latest = useUsers({ page: 0, size: 5, sort: 'id,desc', email: '' })
  const accounts = { ...latest, data: latest.data?.totalElements }
  const rates = useQuery({
    queryKey: ['admin-room-types', 'dashboard-prices'],
    queryFn: ({ signal }) => roomTypeService.rates(signal),
  })
  const categories = { ...rates, data: rates.data?.totalElements }
  const prices = { ...rates, data: rates.data?.content }
  const all = [administrators, customers, receptionists, latest, rates, ...(legacy ? [roomCount, activeCount] : [])]
  return {
    accounts, administrators, customers, receptionists, rooms, active, categories, latest, prices,
    refreshing: all.some((q) => q.isFetching),
    refresh: () => all.forEach((q) => { if (!q.isFetching) void q.refetch() }),
  }
}
