import { useState, type FormEvent } from 'react'
import type { CreateMcpTokenRequest, McpTokenScope } from '../../api/mcpTokensApi'

type McpTokenFormProps = {
  defaultExpirationDays: number
  maxExpirationDays: number
  writeEnabled: boolean
  error: string
  isSubmitting: boolean
  onSubmit: (request: CreateMcpTokenRequest) => void
}

export function McpTokenForm({
  defaultExpirationDays,
  maxExpirationDays,
  writeEnabled,
  error,
  isSubmitting,
  onSubmit,
}: McpTokenFormProps) {
  const [name, setName] = useState('')
  const [scope, setScope] = useState<McpTokenScope>('READ')
  const [days, setDays] = useState(String(defaultExpirationDays))
  const [validationError, setValidationError] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidationError('')

    if (!name.trim()) {
      setValidationError('Token name is required.')
      return
    }

    const expiresInDays = Number(days)

    if (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > maxExpirationDays) {
      setValidationError(`Expiration must be 1 to ${maxExpirationDays} days.`)
      return
    }

    onSubmit({ name: name.trim(), scope, expiresInDays })
  }

  return (
    <form className="panel form-panel" noValidate onSubmit={handleSubmit}>
      <h2>New token</h2>

      <label className="field">
        Name
        <input
          maxLength={100}
          onChange={(event) => setName(event.target.value)}
          placeholder="Where the token is used, e.g. Work laptop"
          type="text"
          value={name}
        />
      </label>

      <label className="field">
        Permissions
        <select
          onChange={(event) => setScope(event.target.value as McpTokenScope)}
          value={scope}
        >
          <option value="READ">Read only</option>
          <option value="WRITE">Read and write</option>
        </select>
      </label>
      {scope === 'WRITE' && !writeEnabled ? (
        <p className="helper-text">
          Write tools are turned off on this server, so for now this token can only read.
        </p>
      ) : null}

      <label className="field">
        Expires in days (max {maxExpirationDays})
        <input
          max={maxExpirationDays}
          min={1}
          onChange={(event) => setDays(event.target.value)}
          type="number"
          value={days}
        />
      </label>

      {validationError ? <p className="form-error">{validationError}</p> : null}
      {error ? <p className="form-error">{error}</p> : null}

      <button className="primary-button form-action" disabled={isSubmitting}>
        {isSubmitting ? 'Creating...' : 'Create token'}
      </button>
    </form>
  )
}
