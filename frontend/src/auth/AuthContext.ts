import { createContext } from 'react'
import type { CurrentUser, LoginRequest } from '../api/authApi'

export type AuthContextValue = {
  /** True until the startup attempt to restore the session has finished. */
  isLoading: boolean
  user: CurrentUser | null
  canEditTickets: boolean
  login: (request: LoginRequest) => Promise<void>
  /** Rejects, keeping the user signed in, if the server could not be told. */
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
