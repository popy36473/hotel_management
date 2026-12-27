import { z } from 'zod'

export interface ApiResponse<T> {
  success: boolean
  message: string
  data: T | null
  errors: unknown
  status: string
}

export interface PageResponse<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  last: boolean
}

export function pageOf<T extends z.ZodType>(item: T) {
  return z.object({
    content: z.array(item),
    page: z.int().nonnegative(),
    size: z.int().positive(),
    totalElements: z.int().nonnegative(),
    totalPages: z.int().nonnegative(),
    last: z.boolean(),
  })
}
