import { expect, test } from '@playwright/test';
import { fillLoginForm, signIn } from './helpers';

test('rejects wrong credentials', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Username').fill('agent');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByText('Invalid username or password.')).toBeVisible();
});

test('returns to the requested page and survives a reload', async ({ page }) => {
  await page.goto('/tickets?status=OPEN');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await fillLoginForm(page, 'agent');

  await expect(page).toHaveURL(/\/tickets\?status=OPEN$/);
  await page.reload();
  await expect(page.getByText('agent · agent')).toBeVisible();
  await expect(page.getByLabel('Status')).toHaveValue('OPEN');

  // The refresh token must stay out of reach for scripts, and nothing may be stored.
  expect(await page.evaluate(() => document.cookie)).toBe('');
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('logs out for good and starts the next user on the ticket list', async ({ page }) => {
  await signIn(page, 'agent');
  await page.getByRole('link', { name: 'MCP tokens' }).click();
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await fillLoginForm(page, 'requester');
  await expect(page.getByRole('heading', { level: 1, name: 'Tickets' })).toBeVisible();
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await page.goto('/mcp-tokens');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('refreshes an expired access token once for parallel requests', async ({ page }) => {
  await signIn(page, 'agent');
  let refreshes = 0;
  page.on('response', (response) => {
    refreshes += response.url().endsWith('/api/auth/refresh') ? 1 : 0;
  });

  // Answer the way the API does once the access token has expired, until it has been refreshed.
  // The tokens themselves cannot be compared: two issued within one second are identical.
  let rejected = 0;
  await page.route(/\/api\/tickets\/\d+/, async (route) => {
    if (refreshes > 0) {
      return route.continue();
    }
    rejected += 1;
    return route.fulfill({ status: 401, json: { message: 'Authentication required' } });
  });
  await page.getByRole('button', { name: /VPN connection does not work/ }).click();

  await expect(page.getByText('Add the first update for this ticket.')).toBeVisible();
  expect(rejected).toBeGreaterThan(1);
  expect(refreshes).toBe(1);
});

test('keeps the session when several tabs restore it at the same time', async ({ context, page }) => {
  await signIn(page, 'agent');
  const tabs = await Promise.all([context.newPage(), context.newPage(), context.newPage()]);
  await Promise.all(tabs.map((tab) => tab.goto('/tickets')));
  await Promise.all(tabs.map((tab) => expect(tab.getByText('agent · agent')).toBeVisible()));

  // A refresh token used twice would revoke the session, so every tab must still be signed in.
  for (const tab of [...tabs, page]) {
    await tab.reload();
    await expect(tab.getByText('agent · agent')).toBeVisible();
  }
});
