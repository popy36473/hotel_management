import { create } from 'zustand'
import type { Account, Session } from '../types/auth'
import { readRefreshToken, saveRefreshToken } from '../utils/token'

export type Notice = 'expired' | 'changed' | 'logoutFailed' | 'memoryOnly' | 'restoreFailed'
interface AuthState {
  user: Account | null
  accessToken: string | null
  refreshToken: string | null
  initializing: boolean
  generation: number
  notice: Notice | null
  destination: '/' | '/login' | null
  signingOut: boolean
}

const refreshToken = readRefreshToken()
export const useAuthStore = create<AuthState>(() => ({
  user: null, accessToken: null, refreshToken, initializing: Boolean(refreshToken),
  generation: 0, notice: null, destination: null, signingOut: false,
}))

export function acceptSession(session: Session, fresh: boolean) {
  const persisted = saveRefreshToken(session.refreshToken)
  useAuthStore.setState((state) => ({
    user: { id: session.id, role: session.roles[0], email: session.email },
    accessToken: session.accessToken, refreshToken: session.refreshToken,
    generation: state.generation + (fresh ? 1 : 0),
    notice: persisted ? null : 'memoryOnly',
  }))
}

export function clearSession(notice: Notice | null = null, destination: AuthState['destination'] = null) {
  saveRefreshToken(null)
  useAuthStore.setState((state) => ({
    user: null, accessToken: null, refreshToken: null, initializing: false,
    signingOut: false, notice, destination, generation: state.generation + 1,
  }))
}
