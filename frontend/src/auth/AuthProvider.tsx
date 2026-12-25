import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
 * Cached server data belongs to one user, so it is dropped when the session ends or changes hands.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<CurrentUser | null>(null)
  const cacheOwnerId = useRef<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [hasLoggedOut, setHasLoggedOut] = useState(false)

  useEffect(
    () =>
      onSessionCleared(() => {
        cacheOwnerId.current = null
        queryClient.clear()
        setUser(null)
      }),
    [queryClient],
  )

  useEffect(
    () =>
      onSessionRefreshed((refreshedUser) => {
        // The refresh cookie is shared, so another tab may have signed in as someone else.
        if (cacheOwnerId.current !== null && cacheOwnerId.current !== refreshedUser.id) {
          void queryClient.resetQueries()
        }

        cacheOwnerId.current = refreshedUser.id
        setUser(refreshedUser)
      }),
    [queryClient],
  )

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
    cacheOwnerId.current = response.user.id
    setUser(response.user)
    setHasLoggedOut(false)
  }, [])

  const logout = useCallback(async () => {
    await logoutRequest()
    setHasLoggedOut(true)
    clearSession()
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      isLoading,
      user,
      hasLoggedOut,
      canEditTickets: user?.role === 'ADMIN' || user?.role === 'AGENT',
      login,
      logout,
    }),
    [hasLoggedOut, isLoading, login, logout, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
