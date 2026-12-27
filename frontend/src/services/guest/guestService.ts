import { z } from 'zod'
import { client, getData, unwrap } from '../api/client'
import type { ApiResponse } from '../../types/api'

export const guestProfile = z.object({
  id: z.int().positive(),
  full_name: z.string().nullable(),
  phone: z.string().nullable(),
})

export const guestService = {
  current(id: number, signal: AbortSignal) {
    return getData('/guests/me', guestProfile.refine(guest => guest.id === id), signal)
  },
  async update(fullName: string, phone: string, generation: number) {
    const { data } = await client.put<ApiResponse<unknown>>('/guests/me', { fullName, phone }, {
      hotelSession: generation,
    })
    unwrap(data, z.null())
  },
}
