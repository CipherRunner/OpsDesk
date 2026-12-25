import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios'
import { applyRefreshedSession, clearSession, getToken } from '../auth/authStorage'
import type { AuthResponse } from './authApi'

declare module 'axios' {
  interface InternalAxiosRequestConfig {
    /** Set once a request has been repeated after a refresh, so it is never repeated twice. */
    retriedAfterRefresh?: boolean
  }
}

const AUTH_PATH_PREFIX = '/auth/'
const AUTH_LOCK = 'opsdesk-auth'
const AUTH_TIMEOUT_MS = 10_000

/** The API requires this header on cookie-authenticated calls as a CSRF defence. */
export const cookieRequestConfig = {
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
  timeout: AUTH_TIMEOUT_MS,
}

export const http = axios.create({
  baseURL: '/api',
})

let refreshInFlight: Promise<AuthResponse> | null = null

/**
 * Runs calls that change the refresh cookie one at a time across all tabs. The cookie is shared,
 * and two tabs sending the same single-use token would look like token theft to the server. Web
 * Locks need a secure context (HTTPS or localhost); elsewhere only this tab is coordinated.
 */
export async function withAuthLock<T>(action: () => Promise<T>): Promise<T> {
  if (!navigator.locks) {
    await refreshInFlight?.catch(() => undefined)
    return action()
  }

  return navigator.locks.request(AUTH_LOCK, action)
}

async function requestRefresh(): Promise<AuthResponse> {
  try {
    const { data } = await http.post<AuthResponse>('/auth/refresh', null, cookieRequestConfig)
    applyRefreshedSession(data.token, data.user)

    return data
  } catch (error) {
    clearSession()
    throw error
  }
}

/** Gets a new access token. Callers that arrive while a refresh is running share its result. */
export function refreshSession(): Promise<AuthResponse> {
  refreshInFlight ??= withAuthLock(requestRefresh).finally(() => {
    refreshInFlight = null
  })

  return refreshInFlight
}

http.interceptors.request.use((config) => {
  const token = getToken()

  if (token) {
    const headers =
      config.headers instanceof AxiosHeaders
        ? config.headers
        : new AxiosHeaders(config.headers)

    headers.set('Authorization', `Bearer ${token}`)
    config.headers = headers
  }

  return config
})

function isAuthRequest(config: InternalAxiosRequestConfig) {
  return config.url?.startsWith(AUTH_PATH_PREFIX) ?? false
}

/**
 * A 401 on an ordinary call usually means the access token has expired: refresh it and repeat the
 * call once. If the refresh fails or the repeated call is rejected too, the session is over and
 * the app returns to the login page.
 */
http.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (
      !(error instanceof AxiosError) ||
      error.response?.status !== 401 ||
      !error.config ||
      isAuthRequest(error.config)
    ) {
      return Promise.reject(error)
    }

    const config = error.config
    const token = getToken()

    if (config.retriedAfterRefresh || !token) {
      clearSession()
      return Promise.reject(error)
    }

    // Another call may have refreshed the token while this one was on its way.
    if (config.headers.get('Authorization') === `Bearer ${token}`) {
      try {
        await refreshSession()
      } catch {
        return Promise.reject(error)
      }
    }

    config.retriedAfterRefresh = true
    return http(config)
  },
)
