import type { Routes } from '@angular/router';
import { signedInGuard, signedOutGuard } from './auth/auth.guards';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [signedOutGuard],
    loadComponent: () => import('./pages/login-page').then((m) => m.LoginPage),
  },
  {
    path: '',
    canActivate: [signedInGuard],
    loadComponent: () => import('./layout/app-layout').then((m) => m.AppLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'tickets' },
      {
        path: 'tickets',
        loadComponent: () => import('./pages/tickets-page').then((m) => m.TicketsPage),
      },
      {
        path: 'tickets/new',
        loadComponent: () => import('./pages/new-ticket-page').then((m) => m.NewTicketPage),
      },
      {
        path: 'tickets/:id',
        loadComponent: () => import('./pages/ticket-detail-page').then((m) => m.TicketDetailPage),
      },
      {
        path: 'mcp-tokens',
        loadComponent: () => import('./pages/mcp-tokens-page').then((m) => m.McpTokensPage),
      },
    ],
  },
  { path: '**', redirectTo: 'tickets' },
];
