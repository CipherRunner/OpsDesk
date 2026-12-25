import { TestBed } from '@angular/core/testing';
import { screen, waitFor } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { FakeApi, ok } from '../testing/fake-api';
import { renderApp, session, signedInAs } from '../testing/render-app';
import type { McpToken } from './api/mcp-tokens-api';
import { AuthService } from './auth/auth.service';

const RAW_TOKEN = 'opsdesk_mcp_raw-secret-value';

const laptop: McpToken = {
  id: 5,
  name: 'Laptop',
  scope: 'READ',
  status: 'ACTIVE',
  createdAt: '2026-06-20T09:15:00Z',
  expiresAt: '2026-07-20T09:15:00Z',
  lastUsedAt: null,
  revokedAt: null,
};

const listOf = (...tokens: McpToken[]) =>
  ok({ tokens, defaultExpirationDays: 30, maxExpirationDays: 90, writeEnabled: false });

describe('MCP tokens page', () => {
  let api: FakeApi;

  beforeEach(() => {
    api = new FakeApi()
      .on('POST /auth/refresh', signedInAs('AGENT'))
      .on('GET /mcp-tokens', listOf())
      .on('POST /mcp-tokens', { status: 201, body: { token: RAW_TOKEN, details: laptop } })
      .on('DELETE /mcp-tokens/5', { status: 204 });
  });

  async function createToken(user = userEvent.setup()) {
    await renderApp(api, '/mcp-tokens');
    await user.type(await screen.findByLabelText('Name'), '  Laptop ');
    await user.click(screen.getByRole('button', { name: 'Create token' }));
    await screen.findByLabelText('Token');
  }

  it('creates a read-only token for the default period and shows it once', async () => {
    await createToken();

    expect(api.sent('POST /mcp-tokens')[0].body).toEqual({
      name: 'Laptop',
      scope: 'READ',
      expiresInDays: 30,
    });
    expect(screen.getByLabelText('Token')).toHaveValue(RAW_TOKEN);
    expect(screen.getByRole('alert')).toHaveTextContent(/will not be shown again/i);
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(RAW_TOKEN);
    await waitFor(() => expect(api.sent('GET /mcp-tokens')).toHaveLength(2));

    await userEvent.click(screen.getByRole('button', { name: 'I have saved it' }));

    expect(await screen.findByLabelText('Name')).toHaveValue('');
    expect(screen.queryByDisplayValue(RAW_TOKEN)).not.toBeInTheDocument();
  });

  it('copies the token and says so when copying is not possible', async () => {
    const user = userEvent.setup();
    await createToken(user);

    await user.click(screen.getByRole('button', { name: 'Copy token' }));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(RAW_TOKEN);

    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    await user.click(screen.getByRole('button', { name: 'Copy token' }));
    expect(await screen.findByText(/copy it manually/i)).toBeInTheDocument();
  });

  it('does not leave a new token on screen for another user', async () => {
    await createToken();

    // Someone else signed in from another tab, which shares the refresh cookie.
    api.on('POST /auth/refresh', session({ id: 2, username: 'other', role: 'REQUESTER' }));
    await TestBed.inject(AuthService).refresh();

    expect(await screen.findByText('other · requester')).toBeInTheDocument();
    expect(await screen.findByLabelText('Name')).toHaveValue('');
    expect(screen.queryByDisplayValue(RAW_TOKEN)).not.toBeInTheDocument();
  });

  it('validates the form and warns that write tools are turned off', async () => {
    const user = userEvent.setup();
    await renderApp(api, '/mcp-tokens');

    await user.click(await screen.findByRole('button', { name: 'Create token' }));
    expect(await screen.findByText('Token name is required.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Name'), 'CI');
    await user.selectOptions(screen.getByLabelText('Permissions'), 'WRITE');
    expect(await screen.findByText(/write tools are turned off/i)).toBeInTheDocument();

    const days = screen.getByLabelText(/expires in days/i);
    expect(days).toHaveValue(30);

    for (const invalid of ['91', '0', '1.5', '']) {
      await user.clear(days);
      if (invalid) {
        await user.type(days, invalid);
      }
      await user.click(screen.getByRole('button', { name: 'Create token' }));
      expect(await screen.findByText('Expiration must be 1 to 90 days.')).toBeInTheDocument();
    }

    expect(api.sent('POST /mcp-tokens')).toHaveLength(0);
  });

  it('revokes a token only after confirmation', async () => {
    api.on('GET /mcp-tokens', listOf(laptop));
    await renderApp(api, '/mcp-tokens');

    await userEvent.click(await screen.findByRole('button', { name: 'Revoke Laptop' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(api.sent('DELETE /mcp-tokens/5')).toHaveLength(0);

    api.on('GET /mcp-tokens', listOf({ ...laptop, status: 'REVOKED' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Revoke Laptop' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm revoke' }));

    expect(await screen.findByText('Revoked')).toBeInTheDocument();
    expect(api.sent('DELETE /mcp-tokens/5')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /revoke/i })).not.toBeInTheDocument();
  });
});
