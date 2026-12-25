import { screen, waitFor, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { FakeApi, ok } from '../testing/fake-api';
import { currentUrl, pageOf, renderApp, signedInAs, vpnTicket } from '../testing/render-app';

const agent = { id: 2, username: 'agent.smith', role: 'AGENT' };
const admin = { id: 3, username: 'admin', role: 'ADMIN' };

describe('tickets', () => {
  let api: FakeApi;

  beforeEach(() => {
    api = new FakeApi()
      .on('POST /auth/refresh', signedInAs('AGENT'))
      .on('GET /tickets', pageOf([]))
      .on('GET /tickets/7', ok(vpnTicket))
      .on('GET /tickets/7/comments', ok([]))
      .on('GET /tickets/7/audit', ok([]))
      .on('GET /users/assignable', ok([admin, agent]));
  });

  const lastQuery = () => api.sent('GET /tickets').at(-1)?.params.toString();
  const openVpnTicket = async () => {
    await renderApp(api, '/tickets/7');
    await screen.findByRole('heading', { level: 1, name: 'VPN access broken' });
  };

  describe('list', () => {
    it('renders loaded tickets', async () => {
      const second = { ...vpnTicket, id: 8, title: 'Email delivery delayed', assignedTo: null };
      api.on('GET /tickets', pageOf([vpnTicket, second]));

      await renderApp(api, '/tickets');

      expect(await screen.findByRole('button', { name: '#7 VPN access broken' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '#8 Email delivery delayed' })).toBeInTheDocument();
      expect(screen.getByText('agent.smith')).toBeInTheDocument();
      expect(screen.getByText('Unassigned')).toBeInTheDocument();
      expect(lastQuery()).toBe('page=0&size=20');
    });

    it('reads filters from the URL and writes changes back', async () => {
      await renderApp(api, '/tickets?status=RESOLVED&priority=BOGUS');

      expect(await screen.findByLabelText('Status')).toHaveValue('RESOLVED');
      expect(screen.getByLabelText('Priority')).toHaveValue('');
      expect(lastQuery()).toBe('status=RESOLVED&page=0&size=20');

      await userEvent.selectOptions(screen.getByLabelText('Priority'), 'HIGH');

      await waitFor(() => expect(lastQuery()).toBe('status=RESOLVED&priority=HIGH&page=0&size=20'));
      expect(currentUrl()).toBe('/tickets?status=RESOLVED&priority=HIGH');
    });

    it('pages through the queue and resets to the first page on filter change', async () => {
      api.on('GET /tickets', pageOf([vpnTicket], 3, 45));

      await renderApp(api, '/tickets');
      expect(await screen.findByText('Page 1 of 3 · 45 tickets')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

      await userEvent.click(screen.getByRole('button', { name: 'Next' }));
      await waitFor(() => expect(lastQuery()).toBe('page=1&size=20'));
      expect(currentUrl()).toBe('/tickets?page=2');

      await userEvent.selectOptions(screen.getByLabelText('Status'), 'OPEN');
      await waitFor(() => expect(lastQuery()).toBe('status=OPEN&page=0&size=20'));
      expect(currentUrl()).toBe('/tickets?status=OPEN');
    });

    it('shows why the list could not be loaded', async () => {
      api.on('GET /tickets', { status: 502, body: '<html>' });

      await renderApp(api, '/tickets');

      expect(await screen.findByText('Request failed with status code 502')).toBeInTheDocument();
    });
  });

  describe('creation', () => {
    it('creates a ticket and opens it', async () => {
      const created = { ...vpnTicket, title: 'Printer needs toner' };
      api.on('POST /tickets', { status: 201, body: created }).on('GET /tickets/7', ok(created));

      await renderApp(api, '/tickets/new');
      await userEvent.type(await screen.findByLabelText('Title'), '  Printer needs toner  ');
      await userEvent.type(screen.getByLabelText('Description'), '  The printer is faded.  ');
      expect(screen.getByLabelText('Priority')).toHaveValue('MEDIUM');
      await userEvent.selectOptions(screen.getByLabelText('Priority'), 'URGENT');
      await userEvent.click(screen.getByRole('button', { name: 'Create ticket' }));

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Printer needs toner' }),
      ).toBeInTheDocument();
      expect(api.sent('POST /tickets')[0].body).toEqual({
        title: 'Printer needs toner',
        description: 'The printer is faded.',
        priority: 'URGENT',
      });
    });

    it('requires a title and shows what the server rejects', async () => {
      const fieldErrors = [{ field: 'description', message: 'must not be blank' }];
      api.on('POST /tickets', { status: 400, body: { message: 'Validation failed', fieldErrors } });

      await renderApp(api, '/tickets/new');
      await userEvent.type(await screen.findByLabelText('Title'), '   ');
      await userEvent.click(screen.getByRole('button', { name: 'Create ticket' }));
      expect(await screen.findByText('Ticket title is required.')).toBeInTheDocument();
      expect(api.sent('POST /tickets')).toHaveLength(0);

      await userEvent.type(screen.getByLabelText('Title'), 'Printer');
      await userEvent.click(screen.getByRole('button', { name: 'Create ticket' }));
      expect(await screen.findByText('description: must not be blank')).toBeInTheDocument();
      expect(screen.queryByText('Ticket title is required.')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create ticket' })).toBeEnabled();
    });
  });

  describe('details', () => {
    it('renders the ticket, its comments and its history', async () => {
      const audit = (id: number, action: string, oldValue: string | null, newValue: string | null) => ({
        id, ticketId: 7, actorId: 2, actorUsername: 'bob', action, oldValue, newValue,
        createdAt: '2026-06-21T10:30:00Z',
      });
      api
        .on('GET /tickets/7/comments', ok([
          { id: 100, ticketId: 7, authorId: 2, authorUsername: 'bob', content: 'Asked for logs.', createdAt: '2026-06-21T11:00:00Z' },
        ]))
        .on('GET /tickets/7/audit', ok([
          audit(1, 'TICKET_CREATED', null, null),
          audit(2, 'STATUS_CHANGED', 'OPEN', 'IN_PROGRESS'),
          audit(3, 'PRIORITY_CHANGED', 'LOW', 'HIGH'),
          audit(4, 'ASSIGNEE_CHANGED', null, 'admin'),
          audit(5, 'ASSIGNEE_CHANGED', 'admin', 'agent.smith'),
          audit(6, 'COMMENT_ADDED', null, null),
        ]));

      await openVpnTicket();

      const panel = screen.getByText('Created by').closest<HTMLElement>('.ticket-detail')!;
      expect(within(panel).getByText('alice')).toBeInTheDocument();
      expect(within(panel).getByText(vpnTicket.description)).toBeInTheDocument();
      expect(within(panel).getByText('Updated')).toBeInTheDocument();
      expect(screen.getByText('Asked for logs.')).toBeInTheDocument();
      await waitFor(() =>
        expect([...document.querySelectorAll('.audit-item span:first-child')].map((item) => item.textContent)).toEqual([
          'bob created the ticket',
          'bob changed status from Open to In progress',
          'bob changed priority from Low to High',
          'bob assigned to admin',
          'bob reassigned from admin to agent.smith',
          'bob added a comment',
        ]),
      );
    });

    it('lets an agent change status, priority and assignee', async () => {
      const inProgress = { ...vpnTicket, status: 'IN_PROGRESS', allowedStatusTransitions: ['OPEN', 'RESOLVED', 'CLOSED'] };
      api
        .on('PATCH /tickets/7/status', ok(inProgress))
        .on('PATCH /tickets/7/priority', ok({ ...inProgress, priority: 'LOW' }))
        .on('PATCH /tickets/7/assignee', ok({ ...inProgress, priority: 'LOW', assignedTo: 'admin' }));

      await openVpnTicket();
      expect(await screen.findByLabelText('Assignee')).toHaveValue('agent.smith');

      await userEvent.selectOptions(screen.getByLabelText('Status'), 'IN_PROGRESS');
      await waitFor(() => expect(screen.getByLabelText('Status')).toHaveValue('IN_PROGRESS'));
      await userEvent.selectOptions(screen.getByLabelText('Priority'), 'LOW');
      await waitFor(() => expect(screen.getByLabelText('Priority')).toHaveValue('LOW'));
      await userEvent.selectOptions(screen.getByLabelText('Assignee'), 'admin');
      await waitFor(() => expect(screen.getByLabelText('Assignee')).toHaveValue('admin'));

      expect(api.sent('PATCH /tickets/7/status')[0].body).toEqual({ status: 'IN_PROGRESS' });
      expect(api.sent('PATCH /tickets/7/priority')[0].body).toEqual({ priority: 'LOW' });
      expect(api.sent('PATCH /tickets/7/assignee')[0].body).toEqual({ assignedTo: 'admin' });
      await waitFor(() => expect(api.sent('GET /tickets/7/audit')).toHaveLength(4));
    });

    it('goes back to the saved value when the server rejects a change', async () => {
      api.on('PATCH /tickets/7/status', { status: 409, body: { message: 'Transition not allowed' } });

      await openVpnTicket();
      await userEvent.selectOptions(screen.getByLabelText('Status'), 'CLOSED');

      expect(await screen.findByText('Transition not allowed')).toBeInTheDocument();
      expect(screen.getByLabelText('Status')).toHaveValue('OPEN');
      expect(screen.getByLabelText('Status')).toBeEnabled();
    });

    it('keeps an assignee who is not in the list', async () => {
      api.on('GET /users/assignable', ok([admin]));
      await openVpnTicket();
      expect(await screen.findByLabelText('Assignee')).toHaveValue('agent.smith');
    });

    it('explains that the assignee list is unavailable', async () => {
      api.on('GET /users/assignable', { status: 500, body: { message: 'Boom' } });
      await openVpnTicket();
      expect(await screen.findByText('Assignee list unavailable: Boom')).toBeInTheDocument();
      expect(screen.queryByLabelText('Assignee')).not.toBeInTheDocument();
    });

    it('is read-only for a requester', async () => {
      api.on('POST /auth/refresh', signedInAs('REQUESTER'));

      await openVpnTicket();

      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      expect(document.querySelectorAll('.readonly-field')).toHaveLength(3);
      expect(api.sent('GET /users/assignable')).toHaveLength(0);
    });

    it('adds a comment and keeps the text when that fails', async () => {
      api.on('POST /tickets/7/comments', { status: 500, body: { message: 'Boom' } });

      await openVpnTicket();
      await userEvent.click(screen.getByRole('button', { name: 'Add comment' }));
      expect(await screen.findByText('Comment content is required.')).toBeInTheDocument();

      await userEvent.type(screen.getByLabelText('Add comment'), ' Rebooted ');
      await userEvent.click(screen.getByRole('button', { name: 'Add comment' }));
      expect(await screen.findByText('Boom')).toBeInTheDocument();
      expect(screen.getByLabelText('Add comment')).toHaveValue(' Rebooted ');

      api.on('POST /tickets/7/comments', (request) => ({
        status: 201,
        body: { id: 1, authorUsername: 'tester', createdAt: '2026-06-21T11:00:00Z', ...(request.body as object) },
      }));
      await userEvent.click(screen.getByRole('button', { name: 'Add comment' }));

      expect(await screen.findByText('Rebooted')).toBeInTheDocument();
      expect(screen.getByLabelText('Add comment')).toHaveValue('');
      expect(screen.queryByText('Boom')).not.toBeInTheDocument();
      await waitFor(() => expect(api.sent('GET /tickets/7/audit')).toHaveLength(2));
    });

    it('rejects an invalid id without asking the server', async () => {
      await renderApp(api, '/tickets/abc');

      expect(await screen.findByText('Invalid ticket id.')).toBeInTheDocument();
      expect(api.log.filter((entry) => entry.startsWith('GET'))).toEqual([]);
    });

    it('says that a ticket does not exist', async () => {
      api.on('GET /tickets/8', { status: 404, body: { message: 'Ticket not found' } })
        .on('GET /tickets/8/comments', { status: 404, body: { message: 'Ticket not found' } })
        .on('GET /tickets/8/audit', { status: 404 });

      await renderApp(api, '/tickets/8');

      expect(await screen.findByText('Ticket not found')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'Ticket 8' })).toBeInTheDocument();
    });
  });
});
