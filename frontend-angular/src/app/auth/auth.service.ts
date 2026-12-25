import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthApi, type AuthResponse, type CurrentUser, type LoginRequest } from '../api/auth-api';

const AUTH_LOCK = 'opsdesk-auth';

/**
 * Owns the session. The access token lives in memory only, so injected script cannot read it from
 * browser storage; after a reload it is obtained again with the HttpOnly refresh cookie.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApi);
  private readonly currentUser = signal<CurrentUser | null>(null);

  private accessToken: string | null = null;
  private refreshInFlight: Promise<void> | null = null;
  private restoreAttempt: Promise<void> | null = null;

  readonly user = this.currentUser.asReadonly();
  readonly canEditTickets = computed(() => {
    const role = this.user()?.role;

    return role === 'ADMIN' || role === 'AGENT';
  });

  constructor() {
    // Earlier versions of the application persisted the token here.
    localStorage.removeItem('opsdesk_token');
  }

  getToken(): string | null {
    return this.accessToken;
  }

  async login(request: LoginRequest): Promise<void> {
    await this.withAuthLock(async () => {
      this.startSession(await firstValueFrom(this.api.login(request)));
    });
  }

  /** Rejects, keeping the user signed in, if the server could not be told. */
  async logout(): Promise<void> {
    await this.withAuthLock(() => firstValueFrom(this.api.logout()));
    this.clearSession();
  }

  /**
   * Signs in again with the refresh cookie, if the browser still has a valid one. Runs once per
   * page load; the route guards wait for it. Never rejects.
   */
  restoreSession(): Promise<void> {
    this.restoreAttempt ??= this.refresh().catch(() => {
      // Not signed in, or the session is over: the login page is shown.
    });

    return this.restoreAttempt;
  }

  /** Gets a new access token. Callers that arrive while a refresh is running share its result. */
  refresh(): Promise<void> {
    this.refreshInFlight ??= this.withAuthLock(() => this.requestRefresh()).finally(() => {
      this.refreshInFlight = null;
    });

    return this.refreshInFlight;
  }

  /** Forgets the session. The layout reacts by returning to the login page. */
  clearSession(): void {
    this.accessToken = null;
    this.currentUser.set(null);
  }

  private async requestRefresh(): Promise<void> {
    try {
      this.startSession(await firstValueFrom(this.api.refresh()));
    } catch (error) {
      this.clearSession();
      throw error;
    }
  }

  private startSession({ token, user }: AuthResponse): void {
    this.accessToken = token;
    this.currentUser.set(user);
  }

  /**
   * Runs calls that change the refresh cookie one at a time across all tabs. The cookie is shared,
   * and two tabs sending the same single-use token would look like token theft to the server. Web
   * Locks need a secure context (HTTPS or localhost); elsewhere only this tab is coordinated.
   */
  private async withAuthLock<T>(action: () => Promise<T>): Promise<T> {
    if (!navigator.locks) {
      await this.refreshInFlight?.catch(() => undefined);
      return action();
    }

    return navigator.locks.request(AUTH_LOCK, action);
  }
}
