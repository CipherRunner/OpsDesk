import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './useAuth'

export function ProtectedRoute() {
  const location = useLocation()
  const { hasLoggedOut, isLoading, user } = useAuth()

  if (isLoading) {
    return null
  }

  if (!user) {
    // After a logout the next user may be someone else, who starts on the default page.
    return <Navigate to="/login" replace state={hasLoggedOut ? null : { from: location }} />
  }

  return <Outlet />
}
