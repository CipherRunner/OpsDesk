import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../auth/AuthProvider'
import { applyRefreshedSession, clearSession, getToken } from '../auth/authStorage'
import { login, logout, restoreSession, type CurrentUserRole } from '../api/authApi'
import {
  createTicket,
  getTicket,
  getTicketAudit,
  getTicketComments,
  getTickets,
  type Ticket,
  type TicketComment,
} from '../api/ticketsApi'
import { getAssignableUsers } from '../api/usersApi'

vi.mock('../api/authApi', () => ({
  login: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
}))

vi.mock('../api/ticketsApi', () => ({
  createTicket: vi.fn(),
  createTicketComment: vi.fn(),
  getTicket: vi.fn(),
  getTicketAudit: vi.fn(),
  getTicketComments: vi.fn(),
  getTickets: vi.fn(),
  updateTicketAssignee: vi.fn(),
  updateTicketPriority: vi.fn(),
  updateTicketStatus: vi.fn(),
}))

vi.mock('../api/usersApi', () => ({
  getAssignableUsers: vi.fn(),
}))

const mockLogin = vi.mocked(login)
const mockLogout = vi.mocked(logout)
const mockRestoreSession = vi.mocked(restoreSession)
const mockCreateTicket = vi.mocked(createTicket)
const mockGetTicket = vi.mocked(getTicket)
const mockGetTicketComments = vi.mocked(getTicketComments)
const mockGetTicketAudit = vi.mocked(getTicketAudit)
const mockGetTickets = vi.mocked(getTickets)
const mockGetAssignableUsers = vi.mocked(getAssignableUsers)

const baseTicket: Ticket = {
  id: 7,
  title: 'VPN access broken',
  description: 'Requester cannot connect to the VPN gateway.',
  status: 'OPEN',
  priority: 'HIGH',
  assignedTo: 'agent.smith',
  createdBy: 'alice',
  createdAt: '2026-06-20T09:15:00Z',
  updatedAt: '2026-06-21T10:30:00Z',
  allowedStatusTransitions: ['IN_PROGRESS', 'RESOLVED', 'CLOSED'],
}

function ticketPage(ticket: Ticket) {
  return { content: [ticket], page: 0, size: 20, totalElements: 1, totalPages: 1 }
}

function renderApp(initialPath: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <App />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

function signInAs(role: CurrentUserRole = 'REQUESTER') {
  mockRestoreSession.mockImplementation(async () => {
    applyRefreshedSession('test-token', { id: 1, username: 'tester', role })
  })
}

beforeEach(() => {
  clearSession()
  vi.clearAllMocks()
  mockLogout.mockResolvedValue(undefined)
  mockRestoreSession.mockRejectedValue(new Error('no refresh cookie'))
  mockGetTickets.mockResolvedValue({
    content: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
  })
  mockGetTicket.mockResolvedValue(baseTicket)
  mockGetTicketComments.mockResolvedValue([])
  mockGetTicketAudit.mockResolvedValue([])
  mockGetAssignableUsers.mockResolvedValue([])
})

describe('OpsDesk user flows', () => {
  it('renders the login form and submits credentials', async () => {
    const user = userEvent.setup()
    mockLogin.mockResolvedValue({
      token: 'session-token',
      user: {
        id: 1,
        username: 'agent',
        role: 'AGENT',
      },
    })

    renderApp('/login')

    await user.type(await screen.findByLabelText(/username/i), 'agent')
    await user.type(screen.getByLabelText(/password/i), 'secret')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(mockLogin).toHaveBeenCalledWith({
      username: 'agent',
      password: 'secret',
    })
    expect(getToken()).toBe('session-token')
    expect(localStorage).toHaveLength(0)
    expect(await screen.findByRole('heading', { name: 'Tickets' })).toBeInTheDocument()
  })

  it('returns to the page that was requested before the login', async () => {
    const user = userEvent.setup()
    mockLogin.mockResolvedValue({
      token: 'session-token',
      user: { id: 1, username: 'agent', role: 'AGENT' },
    })

    renderApp('/tickets/7')
    await user.type(await screen.findByLabelText(/username/i), 'agent')
    await user.type(screen.getByLabelText(/password/i), 'secret')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'VPN access broken' }),
    ).toBeInTheDocument()
  })

  it('starts the next user on the ticket list after a logout', async () => {
    const user = userEvent.setup()
    signInAs('AGENT')
    mockLogin.mockResolvedValue({
      token: 'other-token',
      user: { id: 2, username: 'other', role: 'REQUESTER' },
    })

    renderApp('/tickets/7')
    await user.click(await screen.findByRole('button', { name: 'Logout' }))
    await user.type(await screen.findByLabelText(/username/i), 'other')
    await user.type(screen.getByLabelText(/password/i), 'secret')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Tickets' })).toBeInTheDocument()
  })

  it('returns to the login page when the session is cleared', async () => {
    signInAs()

    renderApp('/tickets')
    expect(await screen.findByRole('heading', { name: 'Tickets' })).toBeInTheDocument()

    act(() => {
      clearSession()
    })

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('restores the session on page load and stays on the requested page', async () => {
    signInAs('AGENT')

    renderApp('/tickets/7')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'VPN access broken' }),
    ).toBeInTheDocument()
    expect(screen.getByText('tester · agent')).toBeInTheDocument()
  })

  it('shows the login page when the session cannot be restored', async () => {
    renderApp('/tickets')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(mockGetTickets).not.toHaveBeenCalled()
  })

  it('logs out on the server and returns to the login page', async () => {
    const user = userEvent.setup()
    signInAs()

    renderApp('/tickets')
    await user.click(await screen.findByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(mockLogout).toHaveBeenCalledTimes(1)
    expect(getToken()).toBeNull()
  })

  it('does not show cached tickets to the next user after a logout', async () => {
    const user = userEvent.setup()
    signInAs('AGENT')
    mockGetTickets.mockResolvedValue(ticketPage(baseTicket))

    renderApp('/tickets')
    expect(await screen.findByText(/VPN access broken/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Logout' }))

    // The next user's own list never arrives, so only a leftover cache entry could be shown.
    mockGetTickets.mockReturnValue(new Promise(() => {}))
    mockLogin.mockResolvedValue({
      token: 'other-token',
      user: { id: 2, username: 'other', role: 'REQUESTER' },
    })
    await user.type(await screen.findByLabelText(/username/i), 'other')
    await user.type(screen.getByLabelText(/password/i), 'secret')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText('other · requester')).toBeInTheDocument()
    expect(screen.queryByText(/VPN access broken/)).not.toBeInTheDocument()
  })

  it('reloads the data when a refresh returns another user', async () => {
    signInAs('AGENT')
    mockGetTickets.mockResolvedValue(ticketPage(baseTicket))

    renderApp('/tickets')
    expect(await screen.findByText(/VPN access broken/)).toBeInTheDocument()

    // Someone else signed in from another tab, which shares the refresh cookie.
    mockGetTickets.mockResolvedValue(ticketPage({ ...baseTicket, id: 9, title: 'Own ticket' }))
    act(() => {
      applyRefreshedSession('other-token', { id: 2, username: 'other', role: 'REQUESTER' })
    })

    expect(await screen.findByText(/Own ticket/)).toBeInTheDocument()
    expect(screen.queryByText(/VPN access broken/)).not.toBeInTheDocument()
  })

  it('keeps the loaded data when a refresh returns the same user', async () => {
    signInAs('AGENT')
    mockGetTickets.mockResolvedValue(ticketPage(baseTicket))

    renderApp('/tickets')
    expect(await screen.findByText(/VPN access broken/)).toBeInTheDocument()

    act(() => {
      applyRefreshedSession('next-token', { id: 1, username: 'tester', role: 'AGENT' })
    })

    expect(screen.getByText(/VPN access broken/)).toBeInTheDocument()
    expect(mockGetTickets).toHaveBeenCalledTimes(1)
  })

  it('stays signed in and says so when the server cannot be told about the logout', async () => {
    const user = userEvent.setup()
    signInAs()
    mockLogout.mockRejectedValue(new Error('Network Error'))

    renderApp('/tickets')
    await user.click(await screen.findByRole('button', { name: 'Logout' }))

    expect(await screen.findByText(/could not sign out/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tickets' })).toBeInTheDocument()
  })

  it('renders loaded tickets on the ticket list page', async () => {
    signInAs()
    mockGetTickets.mockResolvedValue({
      content: [
        baseTicket,
        {
          ...baseTicket,
          id: 8,
          title: 'Email delivery delayed',
          status: 'IN_PROGRESS',
          priority: 'MEDIUM',
          assignedTo: null,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    })

    renderApp('/tickets')

    expect(await screen.findByRole('button', { name: /#7 VPN access broken/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /#8 Email delivery delayed/i })).toBeInTheDocument()
    expect(screen.getByText('agent.smith')).toBeInTheDocument()
    expect(screen.getByText('Unassigned')).toBeInTheDocument()
    expect(mockGetTickets).toHaveBeenCalledWith({
      priority: undefined,
      status: undefined,
      page: 0,
      size: 20,
    })
  })

  it('reads list filters from the URL and writes changes back', async () => {
    const user = userEvent.setup()
    signInAs()

    renderApp('/tickets?status=RESOLVED&priority=BOGUS')

    expect(await screen.findByRole('heading', { name: 'Tickets' })).toBeInTheDocument()
    expect(screen.getByLabelText(/status/i)).toHaveValue('RESOLVED')
    expect(screen.getByLabelText(/priority/i)).toHaveValue('')
    // The heading is there before the request is sent.
    await waitFor(() =>
      expect(mockGetTickets).toHaveBeenCalledWith({
        priority: undefined,
        status: 'RESOLVED',
        page: 0,
        size: 20,
      }),
    )

    await user.selectOptions(screen.getByLabelText(/priority/i), 'HIGH')

    expect(mockGetTickets).toHaveBeenLastCalledWith({
      priority: 'HIGH',
      status: 'RESOLVED',
      page: 0,
      size: 20,
    })
  })

  it('pages through the queue and resets to the first page on filter change', async () => {
    const user = userEvent.setup()
    signInAs()
    mockGetTickets.mockResolvedValue({
      content: [baseTicket],
      page: 0,
      size: 20,
      totalElements: 45,
      totalPages: 3,
    })

    renderApp('/tickets')

    expect(await screen.findByText(/page 1 of 3/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /previous/i })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /next/i }))

    expect(mockGetTickets).toHaveBeenLastCalledWith({
      priority: undefined,
      status: undefined,
      page: 1,
      size: 20,
    })

    await user.selectOptions(screen.getByLabelText(/status/i), 'OPEN')

    expect(mockGetTickets).toHaveBeenLastCalledWith({
      priority: undefined,
      status: 'OPEN',
      page: 0,
      size: 20,
    })
  })

  it('allows creating a ticket from the new ticket form', async () => {
    const user = userEvent.setup()
    const createdTicket: Ticket = {
      ...baseTicket,
      id: 42,
      title: 'Printer needs toner',
      description: 'The finance printer is faded.',
      priority: 'URGENT',
      assignedTo: null,
      createdBy: 'requester',
    }

    signInAs()
    mockCreateTicket.mockResolvedValue(createdTicket)
    mockGetTicket.mockResolvedValue(createdTicket)

    renderApp('/tickets/new')

    await user.type(await screen.findByLabelText(/title/i), '  Printer needs toner  ')
    await user.type(
      screen.getByLabelText(/description/i),
      '  The finance printer is faded.  ',
    )
    await user.selectOptions(screen.getByLabelText(/priority/i), 'URGENT')
    await user.click(screen.getByRole('button', { name: /create ticket/i }))

    expect(mockCreateTicket).toHaveBeenCalledWith({
      title: 'Printer needs toner',
      description: 'The finance printer is faded.',
      priority: 'URGENT',
    })
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Printer needs toner',
      }),
    ).toBeInTheDocument()
  })

  it('renders ticket details, comments, and audit fields', async () => {
    const comments: TicketComment[] = [
      {
        id: 100,
        ticketId: baseTicket.id,
        authorId: 2,
        authorUsername: 'agent.smith',
        content: 'Asked the requester for VPN client logs.',
        createdAt: '2026-06-21T11:00:00Z',
      },
    ]

    signInAs()
    mockGetTicket.mockResolvedValue(baseTicket)
    mockGetTicketComments.mockResolvedValue(comments)
    mockGetTicketAudit.mockResolvedValue([
      {
        id: 1,
        ticketId: baseTicket.id,
        actorId: 3,
        actorUsername: 'alice',
        action: 'TICKET_CREATED',
        oldValue: null,
        newValue: null,
        createdAt: '2026-06-20T09:15:00Z',
      },
      {
        id: 2,
        ticketId: baseTicket.id,
        actorId: 2,
        actorUsername: 'agent.smith',
        action: 'STATUS_CHANGED',
        oldValue: 'OPEN',
        newValue: 'IN_PROGRESS',
        createdAt: '2026-06-21T10:30:00Z',
      },
    ])

    renderApp('/tickets/7')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'VPN access broken',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('Requester cannot connect to the VPN gateway.')).toBeInTheDocument()
    expect(screen.getAllByText('Open').length).toBeGreaterThan(0)
    expect(screen.getAllByText('High').length).toBeGreaterThan(0)
    expect(screen.getAllByText('agent.smith').length).toBeGreaterThan(0)
    expect(screen.getByText('Asked the requester for VPN client logs.')).toBeInTheDocument()

    const detailPanel = screen.getByText('Created by').closest('.ticket-detail')
    expect(detailPanel).not.toBeNull()
    expect(within(detailPanel as HTMLElement).getByText('alice')).toBeInTheDocument()
    expect(within(detailPanel as HTMLElement).getByText('Created')).toBeInTheDocument()
    expect(within(detailPanel as HTMLElement).getByText('Updated')).toBeInTheDocument()
    expect(mockGetTicket).toHaveBeenCalledWith(7)
    expect(mockGetTicketComments).toHaveBeenCalledWith(7)
    expect(await screen.findByText(/created the ticket/i)).toBeInTheDocument()
    expect(screen.getByText(/changed status from Open to In progress/i)).toBeInTheDocument()
    expect(mockGetTicketAudit).toHaveBeenCalledWith(7)
  })
})
