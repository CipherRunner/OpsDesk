import { cookieRequestConfig, http, refreshSession, withAuthLock } from './http'

export type CurrentUserRole = 'ADMIN' | 'AGENT' | 'REQUESTER'

export type LoginRequest = {
  username: string
  password: string
}

export type CurrentUser = {
  id: number
  username: string
  role: CurrentUserRole
}

export type AuthResponse = {
  token: string
  user: CurrentUser
}

export async function login(request: LoginRequest): Promise<AuthResponse> {
  const response = await withAuthLock(() => http.post<AuthResponse>('/auth/login', request))

  return response.data
}

/** Signs in again with the refresh cookie, if the browser still has a valid one. */
export async function restoreSession(): Promise<void> {
  await refreshSession()
}

/** Revokes the refresh token on the server; only the server can remove its HttpOnly cookie. */
export async function logout(): Promise<void> {
  await withAuthLock(() => http.post('/auth/logout', null, cookieRequestConfig))
}
