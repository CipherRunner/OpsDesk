import { useState } from 'react'
import type { McpToken, McpTokenStatus } from '../../api/mcpTokensApi'
import { formatDateTime } from '../../domain/dates'
import { formatEnumLabel } from '../../domain/ticket'

const statusClasses: Record<McpTokenStatus, string> = {
  ACTIVE: 'status-resolved',
  EXPIRED: 'status-closed',
  REVOKED: 'priority-urgent',
}

type McpTokenTableProps = {
  tokens: McpToken[]
  isRevoking: boolean
  onRevoke: (token: McpToken) => void
}

export function McpTokenTable({ tokens, isRevoking, onRevoke }: McpTokenTableProps) {
  const [confirmingId, setConfirmingId] = useState<number | null>(null)

  if (tokens.length === 0) {
    return (
      <div className="empty-state">
        <h2>No tokens yet</h2>
        <p>Create one to connect an MCP client.</p>
      </div>
    )
  }

  function renderAction(token: McpToken) {
    if (token.status !== 'ACTIVE') {
      return null
    }

    if (confirmingId !== token.id) {
      return (
        <button
          aria-label={`Revoke ${token.name}`}
          className="table-link-button danger-link"
          onClick={() => setConfirmingId(token.id)}
          type="button"
        >
          Revoke
        </button>
      )
    }

    return (
      <div aria-label={`Revoke ${token.name}?`} className="token-actions" role="group">
        <span>Clients using it will stop working.</span>
        <button
          className="table-link-button danger-link"
          disabled={isRevoking}
          onClick={() => {
            onRevoke(token)
            setConfirmingId(null)
          }}
          type="button"
        >
          Confirm revoke
        </button>
        <button className="table-link-button" onClick={() => setConfirmingId(null)} type="button">
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className="table-wrap">
      <table className="ticket-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Permissions</th>
            <th scope="col">Status</th>
            <th scope="col">Created</th>
            <th scope="col">Expires</th>
            <th scope="col">Last used</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          {tokens.map((token) => (
            <tr key={token.id}>
              <td className="token-name">{token.name}</td>
              <td>{token.scope === 'WRITE' ? 'Read and write' : 'Read only'}</td>
              <td>
                <span className={`badge ${statusClasses[token.status]}`}>
                  {formatEnumLabel(token.status)}
                </span>
              </td>
              <td>{formatDateTime(token.createdAt)}</td>
              <td>{formatDateTime(token.expiresAt)}</td>
              <td>{token.lastUsedAt ? formatDateTime(token.lastUsedAt) : 'Never'}</td>
              <td>{renderAction(token)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
