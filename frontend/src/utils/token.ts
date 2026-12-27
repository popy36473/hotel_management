const key = 'luxury-hotel.refresh'

export function readRefreshToken() {
  try {
    return sessionStorage.getItem(key) || null
  } catch {
    return null
  }
}

export function saveRefreshToken(value: string | null) {
  try {
    if (value) sessionStorage.setItem(key, value)
    else sessionStorage.removeItem(key)
  } catch {
    // Browsers blocking tab storage can still use the in-memory session.
    return false
  }
  return true
}
