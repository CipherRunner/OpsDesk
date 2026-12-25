import { expect, type Page } from '@playwright/test';

/** Demo accounts, created by the backend when demo data is enabled. */
const passwords = {
  admin: 'admin12345',
  agent: 'agent12345',
  requester: 'requester12345',
  otherrequester: 'otherrequester12345',
};

export type DemoUser = keyof typeof passwords;

export async function fillLoginForm(page: Page, username: DemoUser) {
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(passwords[username]);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function signIn(page: Page, username: DemoUser) {
  await page.goto('/login');
  await fillLoginForm(page, username);
  await expect(page.getByRole('heading', { level: 1, name: 'Tickets' })).toBeVisible();
}

export async function createTicket(page: Page, title: string) {
  await page.getByRole('link', { name: 'New ticket' }).click();
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Description').fill('Created by an end-to-end test.');
  await page.getByLabel('Priority').selectOption('HIGH');
  await page.getByRole('button', { name: 'Create ticket' }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

/** Tests may run repeatedly against one database. */
export const unique = (name: string) => `${name} ${Date.now()}`;
