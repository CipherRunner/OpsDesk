import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import {
  createMcpToken,
  getMcpTokens,
  revokeMcpToken,
  type McpToken,
  type McpTokenList,
} from '../api/mcpTokensApi'
import { restoreSession } from '../api/authApi'
import { AuthProvider } from '../auth/AuthProvider'
import { applyRefreshedSession, clearSession } from '../auth/authStorage'

vi.mock('../api/authApi', () => ({
  login: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
}))

vi.mock('../api/mcpTokensApi', () => ({
  createMcpToken: vi.fn(),
  getMcpTokens: vi.fn(),
  revokeMcpToken: vi.fn(),
}))

const mockCreate = vi.mocked(createMcpToken)
const mockList = vi.mocked(getMcpTokens)
const mockRevoke = vi.mocked(revokeMcpToken)

const RAW_TOKEN = 'opsdesk_mcp_raw-secret-value'

const laptop: McpToken = {
  id: 5,
  name: 'Laptop',
  scope: 'READ',
  status: 'ACTIVE',
  createdAt: '2026-06-20T09:15:00Z',
  expiresAt: '2026-07-20T09:15:00Z',
  lastUsedAt: null,
  revokedAt: null,
}

function listOf(...tokens: McpToken[]): McpTokenList {
  return { tokens, defaultExpirationDays: 30, maxExpirationDays: 90, writeEnabled: false }
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/mcp-tokens']}>
          <App />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )

  return queryClient
}

beforeEach(() => {
  clearSession()
  vi.clearAllMocks()
  vi.mocked(restoreSession).mockImplementation(async () => {
    applyRefreshedSession('test-token', { id: 1, username: 'tester', role: 'AGENT' })
  })
  mockList.mockResolvedValue(listOf())
  mockCreate.mockResolvedValue({ token: RAW_TOKEN, details: laptop })
  mockRevoke.mockResolvedValue(undefined)
})

describe('MCP tokens page', () => {
  it('creates a read-only token for the default period and shows it once', async () => {
    const user = userEvent.setup()
    const queryClient = renderPage()

    await user.type(await screen.findByLabelText('Name'), '  Laptop ')
    await user.click(screen.getByRole('button', { name: 'Create token' }))

    expect(mockCreate).toHaveBeenCalledWith({ name: 'Laptop', scope: 'READ', expiresInDays: 30 })
    expect(await screen.findByLabelText('Token')).toHaveValue(RAW_TOKEN)
    expect(screen.getByRole('alert')).toHaveTextContent(/will not be shown again/i)

    const cached = JSON.stringify([
      queryClient.getQueryCache().getAll().map((query) => query.state),
      queryClient.getMutationCache().getAll().map((mutation) => mutation.state),
    ])
    expect(cached).not.toContain(RAW_TOKEN)
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(RAW_TOKEN)

    await user.click(screen.getByRole('button', { name: 'I have saved it' }))

    expect(screen.queryByDisplayValue(RAW_TOKEN)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('')
  })

  it('does not leave a new token on screen for another user', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(await screen.findByLabelText('Name'), 'Laptop')
    await user.click(screen.getByRole('button', { name: 'Create token' }))
    expect(await screen.findByLabelText('Token')).toHaveValue(RAW_TOKEN)

    // Someone else signed in from another tab, which shares the refresh cookie.
    act(() => {
      applyRefreshedSession('other-token', { id: 2, username: 'other', role: 'REQUESTER' })
    })

    expect(await screen.findByText('other · requester')).toBeInTheDocument()
    expect(screen.queryByDisplayValue(RAW_TOKEN)).not.toBeInTheDocument()
  })

  it('copies the token and says so when copying is not possible', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(await screen.findByLabelText('Name'), 'Laptop')
    await user.click(screen.getByRole('button', { name: 'Create token' }))
    await user.click(await screen.findByRole('button', { name: 'Copy token' }))

    expect(await screen.findByText('Copied.')).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe(RAW_TOKEN)

    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    await user.click(screen.getByRole('button', { name: 'Copy token' }))

    expect(await screen.findByText(/copy it manually/i)).toBeInTheDocument()
  })

  it('validates the form and warns that write tools are turned off', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Create token' }))
    expect(screen.getByText('Token name is required.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Name'), 'CI')
    await user.selectOptions(screen.getByLabelText('Permissions'), 'WRITE')
    expect(screen.getByText(/write tools are turned off/i)).toBeInTheDocument()

    const days = screen.getByLabelText(/expires in days/i)
    await user.clear(days)
    await user.type(days, '91')
    await user.click(screen.getByRole('button', { name: 'Create token' }))

    expect(screen.getByText('Expiration must be 1 to 90 days.')).toBeInTheDocument()
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('revokes a token only after confirmation', async () => {
    const user = userEvent.setup()
    mockList.mockResolvedValue(listOf(laptop))
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Revoke Laptop' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(mockRevoke).not.toHaveBeenCalled()

    mockList.mockResolvedValue(
      listOf({ ...laptop, status: 'REVOKED', revokedAt: '2026-06-21T09:15:00Z' }),
    )
    await user.click(screen.getByRole('button', { name: 'Revoke Laptop' }))
    await user.click(screen.getByRole('button', { name: 'Confirm revoke' }))

    expect(mockRevoke).toHaveBeenCalledWith(5)
    expect(await screen.findByText('Revoked')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /revoke/i })).not.toBeInTheDocument(),
    )
  })
})
