import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getApiErrorMessage } from '../api/apiError'
import {
  createMcpToken,
  type CreatedMcpToken,
  type CreateMcpTokenRequest,
} from '../api/mcpTokensApi'
import { useAuth } from '../auth/useAuth'
import { McpTokenForm } from '../components/mcpTokens/McpTokenForm'
import { McpTokenTable } from '../components/mcpTokens/McpTokenTable'
import { NewTokenPanel } from '../components/mcpTokens/NewTokenPanel'
import { mcpTokenKeys, useMcpTokens, useRevokeMcpToken } from '../queries/mcpTokens'

export function McpTokensPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const tokensQuery = useMcpTokens(user?.id)
  const revokeToken = useRevokeMcpToken()

  // The raw token stays in component state only: no browser storage, no query or mutation cache.
  const [created, setCreated] = useState<CreatedMcpToken | null>(null)
  const [createError, setCreateError] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  async function handleCreate(request: CreateMcpTokenRequest) {
    setCreateError('')
    setIsCreating(true)

    try {
      setCreated(await createMcpToken(request))
      void queryClient.invalidateQueries({ queryKey: mcpTokenKeys.all })
    } catch (error) {
      setCreateError(getApiErrorMessage(error, 'Failed to create token.'))
    } finally {
      setIsCreating(false)
    }
  }

  const list = tokensQuery.data

  return (
    <section className="page">
      <div className="page-header">
        <p className="eyebrow">Integrations</p>
        <h1>MCP tokens</h1>
        <p className="helper-text">
          Let an AI assistant work with tickets as you. A token works only for the MCP server and never
          has more rights than your account.
        </p>
      </div>

      {tokensQuery.error ? (
        <p className="form-error">{getApiErrorMessage(tokensQuery.error, 'Failed to load tokens.')}</p>
      ) : null}

      {created ? (
        <NewTokenPanel
          name={created.details.name}
          onDone={() => setCreated(null)}
          token={created.token}
        />
      ) : null}

      {/* Hidden while a new token is on screen, so that a second one cannot replace it unsaved. */}
      {list && !created ? (
        <McpTokenForm
          defaultExpirationDays={list.defaultExpirationDays}
          error={createError}
          isSubmitting={isCreating}
          maxExpirationDays={list.maxExpirationDays}
          onSubmit={handleCreate}
          writeEnabled={list.writeEnabled}
        />
      ) : null}

      {revokeToken.error ? (
        <p className="form-error">{getApiErrorMessage(revokeToken.error, 'Failed to revoke token.')}</p>
      ) : null}

      {tokensQuery.isPending ? <div className="panel loading-panel">Loading tokens...</div> : null}
      {list ? (
        <McpTokenTable
          isRevoking={revokeToken.isPending}
          onRevoke={(token) => revokeToken.mutate(token.id)}
          tokens={list.tokens}
        />
      ) : null}
    </section>
  )
}
