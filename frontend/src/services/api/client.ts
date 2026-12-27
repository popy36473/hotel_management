import axios from 'axios'
import type { ZodType } from 'zod'
import type { ApiResponse } from '../../types/api'
import { decodeJson, InvalidResponseError } from './json'

export const client = axios.create({
  baseURL: '/api',
  timeout: 12_000,
  headers: { Accept: 'application/json' },
  // Preserve the HTTP status even for an empty proxy error or HTML error page.
  transformResponse: [(raw: unknown) => {
    if (typeof raw !== 'string') return raw
    try {
      return decodeJson(raw)
    } catch {
      return null
    }
  }],
})

export async function getData<T>(
  url: string,
  schema: ZodType<T>,
  signal?: AbortSignal,
  params?: Record<string, string | number | undefined>,
): Promise<T> {
  const { data: body } = await client.get<ApiResponse<unknown>>(url, { signal, params })
  return unwrap(body, schema)
}

export function unwrap<T>(body: ApiResponse<unknown>, schema: ZodType<T>): T {
  if (body?.success !== true) throw new InvalidResponseError()
  const parsed = schema.safeParse(body.data)
  if (!parsed.success) throw new InvalidResponseError()
  return parsed.data
}

export function errorKey(error: unknown, availability = false) {
  if (error instanceof InvalidResponseError) return 'errors.invalidResponse'
  const status = axios.isAxiosError(error) ? error.response?.status : undefined
  if (status === 401) {
    return availability ? 'errors.availabilityRestricted' : 'errors.restricted'
  }
  if (status === 403) return 'errors.restricted'
  if (status === 404) return availability ? 'errors.noAvailabilityService' : 'errors.notFound'
  if (status === 400) return 'errors.badRequest'
  return 'errors.server'
}
