import { Location } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import type { LoginState } from '../auth/auth.guards';
import { AuthService } from '../auth/auth.service';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule],
  templateUrl: './login-page.html',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  protected readonly form = inject(NonNullableFormBuilder).group({ username: '', password: '' });
  protected readonly error = signal('');
  protected readonly isSubmitting = signal(false);

  protected async submit(): Promise<void> {
    this.error.set('');
    this.isSubmitting.set(true);

    try {
      await this.auth.login(this.form.getRawValue());
    } catch {
      this.error.set('Invalid username or password.');
      return;
    } finally {
      this.isSubmitting.set(false);
    }

    const { returnUrl } = (this.location.getState() ?? {}) as LoginState;
    await this.router.navigateByUrl(returnUrl ?? '/tickets', { replaceUrl: true });
  }
}
