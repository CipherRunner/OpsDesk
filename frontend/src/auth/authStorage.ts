import type { CurrentUser } from '../api/authApi'

type SessionClearedListener = () => void
type SessionRefreshedListener = (user: CurrentUser) => void

const sessionClearedListeners = new Set<SessionClearedListener>()
const sessionRefreshedListeners = new Set<SessionRefreshedListener>()

/**
 * The access token lives in memory only, so injected script cannot read it from browser storage.
 * After a reload it is obtained again with the HttpOnly refresh cookie.
 */
let accessToken: string | null = null

// Earlier versions persisted the token here.
localStorage.removeItem('opsdesk_token')

export function getToken(): string | null {
  return accessToken
}

export function setToken(token: string) {
  accessToken = token
}

/**
 * Forgets the current session and tells subscribers (see `onSessionCleared`) so they can react,
 * for example by dropping the signed-in user. Called on logout and when the session cannot be
 * refreshed.
 */
export function clearSession() {
  accessToken = null
  sessionClearedListeners.forEach((listener) => listener())
}

export function onSessionCleared(listener: SessionClearedListener) {
  sessionClearedListeners.add(listener)

  return () => {
    sessionClearedListeners.delete(listener)
  }
}

/** Stores a refreshed token and tells subscribers whose it is; the role may have changed. */
export function applyRefreshedSession(token: string, user: CurrentUser) {
  accessToken = token
  sessionRefreshedListeners.forEach((listener) => listener(user))
}

export function onSessionRefreshed(listener: SessionRefreshedListener) {
  sessionRefreshedListeners.add(listener)

  return () => {
    sessionRefreshedListeners.delete(listener)
  }
}
