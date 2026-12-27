import { useAuthStore, clearSession } from '../stores/authStore'
import { authService } from '../services/auth/authService'
import { useOverlay } from '../stores/useOverlay'

export function useAuth() {
  const user = useAuthStore((s) => s.user)
  const signingOut = useAuthStore((s) => s.signingOut)

  async function logout() {
    const state = useAuthStore.getState()
    if (state.signingOut || !state.user) return
    useAuthStore.setState({ signingOut: true })
    useOverlay.getState().close()
    let failed = false
    try {
      await authService.logout()
    } catch {
      failed = true
    } finally {
      if (state.generation === useAuthStore.getState().generation) {
        clearSession(failed ? 'logoutFailed' : null, '/')
      }
    }
  }

  return { user, signingOut, logout }
}
