import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'

export function ProtectedRoute() {
  const user = useAuthStore((state) => state.user)
  const { pathname, search, hash } = useLocation()
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: pathname + search + hash }} replace />
}
