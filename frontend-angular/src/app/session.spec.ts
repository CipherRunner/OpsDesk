import { TestBed } from '@angular/core/testing';
import { screen, waitFor } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { FakeApi, ok } from '../testing/fake-api';
import { currentUrl, pageOf, renderApp, session, signedInAs, vpnTicket } from '../testing/render-app';
import { AuthService } from './auth/auth.service';

const other = { id: 2, username: 'other', role: 'REQUESTER' } as const;
const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('session in the application', () => {
  let api: FakeApi;

  beforeEach(() => {
    api = new FakeApi()
      .on('POST /auth/refresh', { status: 401 })
      .on('POST /auth/logout', { status: 204 })
      .on('GET /tickets', pageOf([]))
      .on('GET /tickets/7', ok(vpnTicket))
      .on('GET /tickets/7/comments', ok([]))
      .on('GET /tickets/7/audit', ok([]))
      .on('GET /users/assignable', ok([]))
      .on('GET /mcp-tokens', ok({ tokens: [], defaultExpirationDays: 30, maxExpirationDays: 90, writeEnabled: false }));
  });

  async function signIn(username: string) {
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/username/i), username);
    await user.type(screen.getByLabelText(/password/i), 'secret');
    await user.click(screen.getByRole('button', { name: /sign in/i }));
  }

  it('renders the login form and submits credentials', async () => {
    api.on('POST /auth/login', session({ id: 1, username: 'agent', role: 'AGENT' }, 'session-token'));

    await renderApp(api, '/login');
    await signIn('agent');

    expect(await heading('Tickets')).toBeInTheDocument();
    expect(api.sent('POST /auth/login')[0].body).toEqual({ username: 'agent', password: 'secret' });
    expect(TestBed.inject(AuthService).getToken()).toBe('session-token');
    expect(localStorage).toHaveLength(0);
  });

  it('says so when the credentials are wrong', async () => {
    api.on('POST /auth/login', { status: 401, body: { message: 'Invalid' } });

    await renderApp(api, '/login');
    await signIn('agent');

    expect(await screen.findByText('Invalid username or password.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('returns to the page that was requested before the login', async () => {
    api.on('POST /auth/login', signedInAs('AGENT'));

    await renderApp(api, '/tickets?status=OPEN');
    expect(await heading('Sign in')).toBeInTheDocument();
    expect(currentUrl()).toBe('/login');
    expect(api.sent('GET /tickets')).toHaveLength(0);

    await signIn('tester');

    expect(await heading('Tickets')).toBeInTheDocument();
    expect(currentUrl()).toBe('/tickets?status=OPEN');
  });

  it('returns to the login page when the session is cleared', async () => {
    api.on('POST /auth/refresh', signedInAs('REQUESTER'));

    await renderApp(api, '/tickets');
    expect(await heading('Tickets')).toBeInTheDocument();

    TestBed.inject(AuthService).clearSession();

    expect(await heading('Sign in')).toBeInTheDocument();
  });

  it('restores the session on page load and stays on the requested page', async () => {
    api.on('POST /auth/refresh', signedInAs('AGENT'));

    await renderApp(api, '/tickets/7');

    expect(await heading('VPN access broken')).toBeInTheDocument();
    expect(screen.getByText('tester · agent')).toBeInTheDocument();
  });

  it.each(['/', '/login', '/unknown'])('sends a signed-in user from %s to the tickets', async (path) => {
    api.on('POST /auth/refresh', signedInAs('AGENT'));

    await renderApp(api, path);

    expect(await heading('Tickets')).toBeInTheDocument();
    expect(currentUrl()).toBe('/tickets');
  });

  it('logs out on the server and returns to the login page', async () => {
    api.on('POST /auth/refresh', signedInAs('REQUESTER'));

    await renderApp(api, '/tickets');
    await userEvent.click(await screen.findByRole('button', { name: 'Logout' }));

    expect(await heading('Sign in')).toBeInTheDocument();
    expect(api.sent('POST /auth/logout')).toHaveLength(1);
    expect(TestBed.inject(AuthService).getToken()).toBeNull();
  });

  it('starts the next user on the ticket list, without the data of the previous one', async () => {
    api.on('POST /auth/refresh', signedInAs('AGENT')).on('GET /tickets', pageOf([vpnTicket]));

    await renderApp(api, '/tickets/7');
    expect(await heading('VPN access broken')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Logout' }));

    // The next user's own list never arrives, so only leftover data could be shown.
    api
      .on('GET /tickets', () => new Promise<never>(() => undefined))
      .on('POST /auth/login', session(other, 'other-token'));
    await signIn('other');

    expect(await screen.findByText('other · requester')).toBeInTheDocument();
    expect(await heading('Tickets')).toBeInTheDocument();
    expect(screen.queryByText(/VPN access broken/)).not.toBeInTheDocument();
  });

  it('reloads the data when a refresh returns another user', async () => {
    api.on('POST /auth/refresh', signedInAs('AGENT')).on('GET /tickets', pageOf([vpnTicket]));

    await renderApp(api, '/tickets');
    expect(await screen.findByText(/VPN access broken/)).toBeInTheDocument();

    // Someone else signed in from another tab, which shares the refresh cookie.
    api
      .on('POST /auth/refresh', session(other, 'other-token'))
      .on('GET /tickets', pageOf([{ ...vpnTicket, id: 9, title: 'Own ticket' }]));
    await TestBed.inject(AuthService).refresh();

    expect(await screen.findByText(/Own ticket/)).toBeInTheDocument();
    expect(screen.queryByText(/VPN access broken/)).not.toBeInTheDocument();
  });

  it('keeps the loaded data when a refresh returns the same user', async () => {
    api.on('POST /auth/refresh', signedInAs('AGENT')).on('GET /tickets', pageOf([vpnTicket]));

    await renderApp(api, '/tickets');
    expect(await screen.findByText(/VPN access broken/)).toBeInTheDocument();

    api.on('POST /auth/refresh', signedInAs('REQUESTER'));
    await TestBed.inject(AuthService).refresh();

    await waitFor(() => expect(screen.getByText('tester · requester')).toBeInTheDocument());
    expect(screen.getByText(/VPN access broken/)).toBeInTheDocument();
    expect(api.sent('GET /tickets')).toHaveLength(1);
  });

  it('stays signed in and says so when the server cannot be told about the logout', async () => {
    api.on('POST /auth/refresh', signedInAs('REQUESTER')).on('POST /auth/logout', { status: 0 });

    await renderApp(api, '/tickets');
    await userEvent.click(await screen.findByRole('button', { name: 'Logout' }));

    expect(await screen.findByText(/could not sign out/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tickets' })).toBeInTheDocument();
  });
});
