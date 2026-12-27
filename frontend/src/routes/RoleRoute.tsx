import { Navigate, Outlet } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import type { Role } from '../types/auth'

export function RoleRoute({ role, allowDesk }: { role: Role; allowDesk?: boolean }) {
  const user = useAuthStore((state) => state.user)
  return user?.role === role || (allowDesk && user?.role === 'RECEPTIONIST') ? <Outlet /> : <Navigate to="/403" replace />
}
