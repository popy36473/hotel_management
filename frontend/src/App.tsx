import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { CustomerLayout } from './layouts/CustomerLayout'
import { Loading } from './components/common/QueryState'
import HomePage from './pages/public/HomePage'
import NotFoundPage from './pages/public/NotFoundPage'
import { useTranslation } from 'react-i18next'
import { AuthLayout } from './layouts/AuthLayout'
import { SessionNotice } from './components/auth/SessionNotice'
import { useAuthStore } from './stores/authStore'
import { ProtectedRoute } from './routes/ProtectedRoute'
import { RoleRoute } from './routes/RoleRoute'
import { GuestRoute } from './routes/GuestRoute'

const RoomBoard = lazy(() => import('./pages/admin/RoomBoard'))
const AdminLayout = lazy(() => import('./layouts/AdminLayout'))
const ReconciliationPage = lazy(() => import('./pages/admin/ReconciliationPage'))
const DashboardPage = lazy(() => import('./pages/admin/DashboardPage'))
const UsersPage = lazy(() => import('./pages/admin/UsersPage'))
const RoomTypesPage = lazy(() => import('./pages/admin/RoomTypesPage'))
const AdminRoomsPage = lazy(() => import('./pages/admin/RoomsPage'))
const InvoicesPage = lazy(() => import('./pages/admin/InvoicesPage'))
const InvoicePage = lazy(() => import('./pages/admin/InvoicePage'))
const CredentialsPage = lazy(() => import('./pages/auth/CredentialsPage'))
const ChangePasswordPage = lazy(() => import('./pages/auth/ChangePasswordPage'))
const AccountPage = lazy(() => import('./pages/customer/AccountPage'))
const BookingPage = lazy(() => import('./pages/customer/BookingPage'))
const RoomsPage = lazy(() => import('./pages/public/RoomsPage'))
const RoomDetailPage = lazy(() => import('./pages/public/RoomDetailPage'))

export default function App() {
  const initializing = useAuthStore((s) => s.initializing)
  const { t } = useTranslation()
  const destination = useAuthStore((s) => s.destination)
  const { pathname, search, hash } = useLocation()
  const here = pathname + search + hash
  useEffect(() => {
    if (destination === here) useAuthStore.setState({ destination: null })
  }, [destination, here])
  // Complete explicit sign-out navigation before the protected routes see an anonymous user.
  if (destination && destination !== here) return <Navigate to={destination} replace />
  if (initializing) return <main className="session-loading" role="status">{t('auth.restoring')}</main>
  return (
    <>
      <SessionNotice />
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route element={<GuestRoute />}>
            <Route element={<AuthLayout />}>
              <Route path="login" element={<CredentialsPage key="login" />} />
              <Route path="register" element={<CredentialsPage key="register" registering />} />
            </Route>
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route element={<RoleRoute role="ADMIN" />}>
              <Route path="admin" element={<AdminLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="reconciliation" element={<ReconciliationPage />} />
                <Route path="revenue" element={<DashboardPage revenueOnly />} />
                <Route path="users" element={<UsersPage />} />
                <Route path="guests" element={<UsersPage key="guests" customersOnly />} />
                <Route path="room-types" element={<RoomTypesPage />} />
                <Route path="rooms" element={<AdminRoomsPage />} />
              </Route>
            </Route>
            <Route element={<RoleRoute role="ADMIN" allowDesk />}>
              <Route path="receptionist" element={<AdminLayout />}>
                <Route index element={<RoomBoard />} />
                <Route path="housekeeping" element={<RoomBoard key="clean" housekeeping />} />
              </Route>
              <Route path="admin" element={<AdminLayout />}>
                <Route path="bookings" element={<InvoicesPage key="bookings" bookingsOnly />} />
                <Route path="invoices" element={<InvoicesPage key="invoices" />} />
                <Route path="invoices/:id" element={<InvoicePage />} />
              </Route>
            </Route>
          </Route>
          <Route element={<CustomerLayout />}>
            <Route index element={<HomePage />} />
            <Route path="rooms" element={<Suspense fallback={<Loading />}><RoomsPage /></Suspense>} />
            <Route path="rooms/:id" element={<Suspense fallback={<Loading />}><RoomDetailPage /></Suspense>} />
            <Route element={<ProtectedRoute />}>
              <Route path="account" element={<AccountPage />} />
              <Route path="account/change-password" element={<ChangePasswordPage />} />
              <Route element={<RoleRoute role="CUSTOMER" />}>
                <Route path="bookings/refunds" element={<BookingPage refunds />} />
                <Route path="bookings/invoices" element={<BookingPage history />} />
                <Route path="bookings/:id?" element={<BookingPage />} />
              </Route>

            </Route>
            <Route path="403" element={<NotFoundPage forbidden />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  )
}
