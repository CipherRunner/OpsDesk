import { HttpBackend } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { App } from '../app/app';
import type { CurrentUser, UserRole } from '../app/api/auth-api';
import type { Ticket } from '../app/api/tickets-api';
import { appConfig } from '../app/app.config';
import { type FakeApi, ok } from './fake-api';

export const tester: CurrentUser = { id: 1, username: 'tester', role: 'REQUESTER' };

export const session = (user: CurrentUser, token = 'test-token') => ok({ token, user });

export function signedInAs(role: UserRole) {
  return session({ ...tester, role });
}

/** Starts the real application, with its real configuration, against the fake API. */
export async function renderApp(api: FakeApi, path: string): Promise<void> {
  TestBed.configureTestingModule({
    providers: [...appConfig.providers, { provide: HttpBackend, useValue: api }],
  });
  TestBed.createComponent(App);
  await TestBed.inject(Router).navigateByUrl(path);
}

export const currentUrl = () => TestBed.inject(Router).url;

export const vpnTicket: Ticket = {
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
};

export function pageOf(tickets: Ticket[], totalPages = 1, totalElements = tickets.length) {
  return ok({ content: tickets, page: 0, size: 20, totalElements, totalPages });
}
