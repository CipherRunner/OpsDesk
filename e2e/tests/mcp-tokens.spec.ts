import { expect, test } from '@playwright/test';
import { signIn, unique } from './helpers';

test('creates, copies and revokes an MCP token', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const name = unique('Laptop');
  await signIn(page, 'requester');
  await page.getByRole('link', { name: 'MCP tokens' }).click();

  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create token' }).click();
  const token = await page.getByLabel('Token', { exact: true }).inputValue();
  expect(token).toMatch(/^opsdesk_mcp_/);

  await page.getByRole('button', { name: 'Copy token' }).click();
  await expect(page.getByText('Copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(token);

  // Shown once: leaving and coming back must not bring it up again.
  await page.getByRole('link', { name: 'Tickets', exact: true }).click();
  await page.getByRole('link', { name: 'MCP tokens' }).click();
  const row = page.getByRole('row').filter({ hasText: name });
  await expect(row.getByText('Active')).toBeVisible();
  await expect(page.getByLabel('Token', { exact: true })).toHaveCount(0);

  await row.getByRole('button', { name: `Revoke ${name}` }).click();
  await row.getByRole('button', { name: 'Confirm revoke' }).click();
  await expect(row.getByText('Revoked')).toBeVisible();
  await expect(row.getByRole('button')).toHaveCount(0);
});
