import { useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { invoiceService } from '../../services/admin/invoiceService'
import { ResubmitRequired } from '../../services/auth/session'
import type { Charge } from '../../services/booking/invoice'
import { useAuthStore } from '../../stores/authStore'

export function useInvoiceQuantity(id: string) {
  const cache = useQueryClient()
  const generation = useAuthStore(s => s.generation)
  const locked = useRef(false)
  const mutation = useMutation({
    networkMode: 'always', retry: false, gcTime: 0,
    mutationFn: ({ itemId, expected, target, key }: {
      itemId: string; expected: number; target: number; key: string
    }) => invoiceService.changeQuantity(id, itemId, expected, target, generation, key),
    onSettled: async () => {
      try {
        if (useAuthStore.getState().generation !== generation) return
        await Promise.all(['admin-invoice', 'admin-bills', 'admin-analytics', 'settlement'].map(group =>
          cache.invalidateQueries({ queryKey: [group, generation] })))
      } finally {
        locked.current = false
      }
    },
  })
  const { error } = mutation
  return {
    busy: mutation.isPending,
    error: !error ? null : error instanceof ResubmitRequired ? 'auth.resubmit'
      : axios.isAxiosError(error) && error.response?.status === 409
        ? 'billing.service.changed' : 'billing.service.quantityError',
    reset: mutation.reset,
    change(item: Charge, target: number) {
      if (locked.current || item.quantity == null) return
      locked.current = true
      mutation.mutate({ itemId: item.id, expected: item.quantity, target, key: crypto.randomUUID() })
    },
  }
}
