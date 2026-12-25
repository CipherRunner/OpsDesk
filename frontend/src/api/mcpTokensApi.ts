import { http } from './http'

export type McpTokenScope = 'READ' | 'WRITE'

export type McpTokenStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED'

export type McpToken = {
  id: number
  name: string
  scope: McpTokenScope
  status: McpTokenStatus
  createdAt: string
  expiresAt: string
  lastUsedAt: string | null
  revokedAt: string | null
}

export type McpTokenList = {
  tokens: McpToken[]
  defaultExpirationDays: number
  maxExpirationDays: number
  writeEnabled: boolean
}

export type CreateMcpTokenRequest = {
  name: string
  scope: McpTokenScope
  expiresInDays: number
}

export type CreatedMcpToken = {
  /** The full token. The server never returns it again. */
  token: string
  details: McpToken
}

export async function getMcpTokens() {
  const response = await http.get<McpTokenList>('/mcp-tokens')

  return response.data
}

export async function createMcpToken(request: CreateMcpTokenRequest) {
  const response = await http.post<CreatedMcpToken>('/mcp-tokens', request)

  return response.data
}

export async function revokeMcpToken(id: number) {
  await http.delete(`/mcp-tokens/${id}`)
}
