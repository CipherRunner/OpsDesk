import { useState } from 'react'

type NewTokenPanelProps = {
  name: string
  token: string
  onDone: () => void
}

/** Shows a token that has just been created. The value lives only as long as this panel. */
export function NewTokenPanel({ name, token, onDone }: NewTokenPanelProps) {
  const [copyResult, setCopyResult] = useState<'' | 'copied' | 'failed'>('')

  async function handleCopy() {
    try {
      // Undefined outside a secure context (HTTPS or localhost), which also ends up in catch.
      await navigator.clipboard.writeText(token)
      setCopyResult('copied')
    } catch {
      setCopyResult('failed')
    }
  }

  return (
    <div className="panel form-panel token-panel">
      <h2>Token “{name}” created</h2>
      <p role="alert">
        <strong>Copy the token now. It will not be shown again.</strong> Anyone who has it can use the
        MCP server on your behalf, so do not share or commit it.
      </p>

      <label className="field">
        Token
        <input
          autoComplete="off"
          className="token-value"
          onFocus={(event) => event.target.select()}
          readOnly
          type="text"
          value={token}
        />
      </label>

      <div className="token-actions">
        <button className="primary-button" onClick={handleCopy} type="button">
          Copy token
        </button>
        <button className="pagination-button" onClick={onDone} type="button">
          I have saved it
        </button>
        <span aria-live="polite" className="helper-text">
          {copyResult === 'copied' ? 'Copied.' : null}
          {copyResult === 'failed' ? 'Could not copy. Select the token and copy it manually.' : null}
        </span>
      </div>
    </div>
  )
}
