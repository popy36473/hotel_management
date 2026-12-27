import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../stores/authStore'
import { userService } from '../../services/admin/userService'
import type { Role } from '../../types/auth'
import type { UserSearch } from '../../utils/userSearch'

function useUserKey() {
  const generation = useAuthStore((state) => state.generation)
  return ['admin-users', generation] as const
}

export function useUsers(filters: UserSearch) {
  return useQuery({
    queryKey: [...useUserKey(), 'list', filters],
    queryFn: ({ signal }) => userService.list(filters, signal),
  })
}

export function useUserCount(role?: Role, enabled = true) {
  return useQuery({
    queryKey: [...useUserKey(), 'count', role],
    queryFn: ({ signal }) => userService.list({ page: 0, size: 1, email: '', role, sort: 'id,desc' }, signal),
    select: (data) => data.totalElements,
    enabled,
  })
}

export function useUserDetail(id: number, expectedRole?: Role) {
  return useQuery({
    queryKey: [...useUserKey(), 'detail', id, expectedRole],
    queryFn: ({ signal }) => userService.detail(id, signal, expectedRole),
    gcTime: 0,
  })
}

export function useAccountMutation<T>(mutationFn: (variables: T) => Promise<unknown>) {
  const client = useQueryClient()
  const queryKey = useUserKey()
  return useMutation({
    mutationFn, gcTime: 0, retry: false, networkMode: 'always',
    onSuccess: () => { void client.invalidateQueries({ queryKey }) },
  })
}
