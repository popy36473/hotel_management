import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { skipToken, useQuery } from '@tanstack/react-query'
import { roomTypeService } from '../../services/roomType/roomTypeService'
import { pageParams, readPage, type AdminPage } from '../../utils/adminPaging'

export function useRoomTypeList() {
  const [params, setParams] = useSearchParams()
  const name = params.get('name')?.trim() ?? ''
  const filters = { ...readPage(params), name }
  const [input, setInput] = useState({ original: name, value: name })
  if (input.original !== name) setInput({ original: name, value: name })

  const update = useCallback((changes: Partial<AdminPage> & { name?: string }, replace = false) => {
    setParams((previous) => {
      const next = pageParams({ ...readPage(previous), page: 0, ...changes })
      const term = changes.name ?? name
      if (term) next.set('name', term)
      return next
    }, { replace })
  }, [name, setParams])

  useEffect(() => {
    const term = input.value.trim()
    if (term === name) return
    const timer = window.setTimeout(() => update({ name: term }, true), 400)
    return () => window.clearTimeout(timer)
  }, [input.value, name, update])

  const list = useQuery({
    queryKey: ['admin-room-types', 'list', filters],
    queryFn: ({ signal }) => roomTypeService.page(filters, signal),
    enabled: name.length <= 100,
  })
  const pages = list.data?.totalPages
  useEffect(() => {
    if (!list.isFetching && !list.error && pages !== undefined && filters.page > Math.max(0, pages - 1)) {
      update({ page: Math.max(0, pages - 1) }, true)
    }
  }, [filters.page, pages, update, list.isFetching, list.error])

  function clear() {
    setInput({ original: '', value: '' })
    update({ name: '', sort: 'id,desc' })
  }
  return {
    list, filters, update, clear, input: input.value,
    setInput: (value: string) => setInput({ original: name, value }),
  }
}

export function useRoomTypeDetail(id?: number) {
  return useQuery({
    queryKey: ['admin-room-types', 'detail', id],
    queryFn: id === undefined ? skipToken : ({ signal }) => roomTypeService.detail(id, signal),
    staleTime: 0,
    gcTime: 0,
  })
}
