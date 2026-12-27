import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { roomService } from '../../services/room/roomService'
import { useAuthStore } from '../../stores/authStore'
import { inventoryParams, readInventory, type InventoryFilters } from '../../utils/adminRoom'

export function useRoomInventory() {
  const generation = useAuthStore((state) => state.generation)
  const [params, setParams] = useSearchParams()
  const filters = readInventory(params)
  // Consecutive dropdown changes can arrive before the previous navigation renders.
  const latest = useRef(params)
  useLayoutEffect(() => { latest.current = params }, [params])
  const { roomNumber, page } = filters
  const [input, setInput] = useState({ original: roomNumber, value: roomNumber })
  if (input.original !== roomNumber) setInput({ original: roomNumber, value: roomNumber })

  const update = useCallback((changes: Partial<InventoryFilters>, replace = false) => {
    latest.current = inventoryParams({ ...readInventory(latest.current), page: 0, ...changes })
    setParams(latest.current, { replace })
  }, [setParams])

  useEffect(() => {
    const term = input.value.trim()
    if (term === roomNumber) return
    const timer = window.setTimeout(() => update({ roomNumber: term }, true), 400)
    return () => window.clearTimeout(timer)
  }, [input.value, roomNumber, update])

  const list = useQuery({
    queryKey: ['admin-rooms', generation, 'list', filters],
    queryFn: ({ signal }) => roomService.inventory(filters, signal),
  })
  const pages = list.data?.totalPages
  useEffect(() => {
    if (!list.isFetching && !list.error && pages !== undefined && page > Math.max(0, pages - 1)) {
      update({ page: Math.max(0, pages - 1) }, true)
    }
  }, [page, pages, update, list.isFetching, list.error])

  function clear() {
    setInput({ original: '', value: '' })
    update({ roomNumber: '', roomType: '', status: undefined, sort: 'id,desc' })
  }

  return {
    list, filters, update, clear, input: input.value,
    setInput: (value: string) => setInput({ original: roomNumber, value }),
  }
}

export function useInventoryDetail(id?: number) {
  const generation = useAuthStore((state) => state.generation)
  return useQuery({
    queryKey: ['admin-room-detail', generation, id],
    queryFn: id === undefined ? skipToken : ({ signal }) => roomService.inventoryDetail(id, signal),
    staleTime: 0,
    gcTime: 0,
  })
}

export function useInventoryMutation<T, R>(
  mutationFn: (input: T) => Promise<R>, section: 'inventory' | 'roomTypes' = 'inventory',
) {
  const client = useQueryClient()
  return useMutation({
    mutationFn, gcTime: 0, retry: false, networkMode: 'always',
    onSuccess: () => {
      // Rooms include the current type name, rate, capacity and amenities.
      const keys = ['admin-rooms', 'rooms', 'availability']
      if (section === 'roomTypes') keys.push('admin-room-types', 'room-types')
      for (const key of keys) {
        void client.invalidateQueries({ queryKey: [key] })
      }
    },
  })
}
