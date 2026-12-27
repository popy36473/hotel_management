import { z } from 'zod'
import { stayError } from './dates'
import { filterError } from './roomSearch'

// Both submit buttons on /rooms validate the same dates, guest count and filters.
export function searchFormSchema(allowUndated: boolean) {
  return z.object({
    arrival: z.string(),
    departure: z.string(),
    capacity: z.number(),
    roomNumber: z.string().trim(),
    roomType: z.string(),
    minPrice: z.string().trim(),
    maxPrice: z.string().trim(),
  }).superRefine((values, ctx) => {
    const stayIssue = stayError(values, allowUndated)
    if (stayIssue) ctx.addIssue({ code: 'custom', path: [stayIssue.field], message: stayIssue.message })
    const issue = filterError(values)
    if (issue) {
      const field = issue === 'validation.filters'
        ? (values.roomNumber.length > 20 ? 'roomNumber' : 'roomType')
        : (/^\d{0,16}$/u.test(values.minPrice) ? 'maxPrice' : 'minPrice')
      ctx.addIssue({ code: 'custom', path: [field], message: issue })
    }
  })
}
