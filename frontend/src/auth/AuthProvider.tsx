import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  login as loginRequest,
  logout as logoutRequest,
  restoreSession,
  type CurrentUser,
  type LoginRequest,
} from '../api/authApi'
import { AuthContext, type AuthContextValue } from './AuthContext'
import { clearSession, onSessionCleared, onSessionRefreshed, setToken } from './authStorage'

/**
 * Owns the signed-in user. Nothing is kept in browser storage: on startup the session is restored
 * with the refresh cookie, and every refresh returns the user as the server sees them now.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => onSessionCleared(() => setUser(null)), [])
  useEffect(() => onSessionRefreshed(setUser), [])

  useEffect(() => {
    let ignore = false

    restoreSession()
      .catch(() => {
        // Not signed in, or the session is over: the login page is shown.
      })
      .finally(() => {
        if (!ignore) {
          setIsLoading(false)
        }
      })

    return () => {
      ignore = true
    }
  }, [])


  const login = useCallback(async (request: LoginRequest) => {
    const response = await loginRequest(request)

    setToken(response.token)
    setUser(response.user)
  }, [])

  const logout = useCallback(async () => {
    await logoutRequest()
    clearSession()
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      isLoading,
      user,
      canEditTickets: user?.role === 'ADMIN' || user?.role === 'AGENT',
      login,
      logout,
    }),
    [isLoading, login, logout, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
