import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Role } from '../../types/auth'
import { readUsers, userParams, type UserSearch } from '../../utils/userSearch'

export function useUserSearch(fixedRole?: Role) {
  const [params, setParams] = useSearchParams()
  const filters = readUsers(params, fixedRole)
  const [input, setInput] = useState({ original: filters.email, value: filters.email })
  // Back/forward navigation can change the email without remounting the page.
  if (input.original !== filters.email) setInput({ original: filters.email, value: filters.email })

  const update = useCallback((changes: Partial<UserSearch>, replace = false) => {
    setParams((previous) => {
      const next = { ...readUsers(previous), page: 0, ...changes }
      // The guest page owns its role filter. Only editable filters belong in its URL.
      if (fixedRole) delete next.role
      return userParams(next)
    }, { replace })
  }, [setParams, fixedRole])

  useEffect(() => {
    const email = input.value.trim()
    if (email === filters.email) return
    const timer = window.setTimeout(() => update({ email }, true), 400)
    return () => window.clearTimeout(timer)
  }, [filters.email, input.value, update])

  function clear() {
    setInput({ original: '', value: '' })
    update({ email: '', role: undefined, sort: 'id,desc' })
  }
  return {
    filters, fixedRole, update, clear, email: input.value,
    setEmail: (value: string) => setInput({ original: filters.email, value }),
  }
}
