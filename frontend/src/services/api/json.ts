export class InvalidResponseError extends Error {}

// Numeric(16,0) can contain values outside JavaScript's safe integer range.
// Reject them when the browser cannot supply the exact JSON source digits.
export function decodeJson(raw: string): unknown {
  return JSON.parse(raw, (key: string, value: unknown, context?: { source: string }) => {
    if (['total', 'amount', 'room_total', 'rate', 'extras', 'deposit_paid', 'balance_due', 'overpayment', 'netPaid', 'refunded', 'due', 'deposit', 'change', 'received', 'expected', 'paid', 'remaining'].includes(key)
        && typeof value === 'number' && !Number.isSafeInteger(value)) {
      const digits = key === 'remaining' ? /^-?\d{16,19}$/u : /^\d{16,19}$/u
      if (!context || !digits.test(context.source)) throw new InvalidResponseError()
      return BigInt(context.source)
    }
    if (key === 'pricePerNight' && typeof value === 'number' && !Number.isSafeInteger(value)) {
      if (!context || !/^\d{16}$/u.test(context.source)) throw new InvalidResponseError()
      return BigInt(context.source)
    }
    return value
  })
}
