import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import { afterLogin } from '../utils/authRoutes'

export function GuestRoute() {
  const user = useAuthStore((state) => state.user)
  const { state } = useLocation()
  return user ? <Navigate to={afterLogin(user.role, state?.from)} replace /> : <Outlet />
}
