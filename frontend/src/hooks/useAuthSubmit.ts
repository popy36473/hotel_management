import { useRef } from 'react'
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { authErrors } from '../utils/authForm'

export function useAuthSubmit<T extends FieldValues, Values = T>(
  action: Parameters<typeof authErrors>[1],
  setError: UseFormSetError<T>,
  send: (values: Values) => Promise<void>,
) {
  const busy = useRef(false)
  return async (values: Values) => {
    if (busy.current) return
    busy.current = true
    try {
      await send(values)
    } catch (error) {
      const { fields, root } = authErrors(error, action)
      if (root) setError('root', { message: root })
      for (const [name, message] of Object.entries(fields)) {
        setError(name as Path<T>, { message }, { shouldFocus: true })
      }
    } finally {
      busy.current = false
    }
  }
}
