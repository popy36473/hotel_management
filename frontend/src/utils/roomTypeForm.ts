import { z } from 'zod'

const note = z.string().max(1000, 'roomTypes.textLength').transform((value) => value.trim() ? value : null)

export const roomTypeForm = z.object({
  name: z.string().trim().toUpperCase().min(1, 'auth.required').max(100, 'roomTypes.nameLength'),
  capacity: z.string().trim().regex(/^\d+$/u, 'roomTypes.invalidCapacity').transform(Number)
    .pipe(z.int32('roomTypes.invalidCapacity').positive('roomTypes.invalidCapacity')),
  pricePerNight: z.string().trim().regex(/^\d{1,16}$/u, 'roomTypes.invalidPrice')
    .refine((price) => /[1-9]/u.test(price), 'roomTypes.invalidPrice')
    // Jackson accepts decimal strings for BigDecimal. Never round a 16-digit rate.
    .transform((price) => Number.isSafeInteger(Number(price)) ? Number(price) : price),
  amenities: note,
  description: note,
})

export type RoomTypeInput = z.output<typeof roomTypeForm>
