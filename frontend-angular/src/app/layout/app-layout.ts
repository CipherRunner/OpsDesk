import { Component, effect, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import type { LoginState } from '../auth/auth.guards';
import { AuthService } from '../auth/auth.service';

@Component({
  selector: 'app-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app-layout.html',
})
export class AppLayout {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly navItems = [
    { to: '/tickets', label: 'Tickets' },
    { to: '/mcp-tokens', label: 'MCP tokens' },
  ];

  protected readonly user = this.auth.user;
  protected readonly logoutError = signal('');
  private isLoggingOut = false;

  constructor() {
    // Guards run only on navigation, so a session that ends on an open page is handled here.
    effect(() => {
      if (!this.user() && !this.isLoggingOut) {
        void this.router.navigateByUrl('/login', {
          replaceUrl: true,
          state: { returnUrl: this.router.url } satisfies LoginState,
        });
      }
    });
  }

  protected async logout(): Promise<void> {
    this.logoutError.set('');
    this.isLoggingOut = true;

    try {
      await this.auth.logout();
    } catch {
      this.isLoggingOut = false;
      this.logoutError.set('Could not sign out. Check your connection and try again.');
      return;
    }

    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
