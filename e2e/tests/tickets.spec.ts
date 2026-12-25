import { expect, test } from '@playwright/test';
import { createTicket, signIn, unique } from './helpers';

test('filters the queue through the URL', async ({ page }) => {
  await signIn(page, 'agent');

  await page.getByLabel('Status').selectOption('CLOSED');
  await expect(page).toHaveURL(/\/tickets\?status=CLOSED$/);
  await expect(page.getByRole('button', { name: /Monitor flickers after login/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Laptop fan is very loud/ })).toBeHidden();

  await page.getByLabel('Status').selectOption('');
  await expect(page).toHaveURL(/\/tickets$/);
});

test('a requester creates a ticket and an agent works on it', async ({ browser, page }) => {
  const title = unique('Printer is out of toner');
  await signIn(page, 'requester');
  await createTicket(page, title);
  await expect(page.getByRole('combobox')).toHaveCount(0);
  const ticketUrl = page.url();

  const agentPage = await (await browser.newContext()).newPage();
  await signIn(agentPage, 'agent');
  await agentPage.goto(ticketUrl);
  await agentPage.getByLabel('Status').selectOption('IN_PROGRESS');
  await expect(agentPage.getByLabel('Status')).toHaveValue('IN_PROGRESS');
  await agentPage.getByLabel('Priority').selectOption('URGENT');
  await expect(agentPage.getByLabel('Priority')).toHaveValue('URGENT');
  await agentPage.getByLabel('Assignee').selectOption('admin');
  await expect(agentPage.getByLabel('Assignee')).toHaveValue('admin');
  await agentPage.getByLabel('Add comment').fill('New toner is on its way.');
  await agentPage.getByRole('button', { name: 'Add comment' }).click();
  await expect(agentPage.getByLabel('Add comment')).toHaveValue('');
  await expect(agentPage.getByText('changed status from Open to In progress')).toBeVisible();
  await expect(agentPage.getByText('added a comment')).toBeVisible();

  await page.reload();
  await expect(page.getByText('New toner is on its way.')).toBeVisible();
  await expect(page.locator('.ticket-detail .badge')).toHaveText(['In progress', 'Urgent']);
});

test("does not show another requester's ticket", async ({ browser, page }) => {
  const title = unique('Private ticket');
  await signIn(page, 'requester');
  await createTicket(page, title);

  const otherPage = await (await browser.newContext()).newPage();
  await signIn(otherPage, 'otherrequester');
  await otherPage.goto(page.url());

  // React shows a load error only after TanStack Query has retried, which takes about 7 seconds.
  await expect(otherPage.getByText('Ticket not found')).toBeVisible({ timeout: 15_000 });
  await expect(otherPage.getByText(title)).toHaveCount(0);
});
