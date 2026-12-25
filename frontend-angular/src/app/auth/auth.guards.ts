import { inject } from '@angular/core';
import { RedirectCommand, Router, type CanActivateFn } from '@angular/router';
import { AuthService } from './auth.service';

/** Navigation state for the login page: where to go once signed in. Not visible in the URL. */
export type LoginState = {
  returnUrl?: string;
};

export const signedInGuard: CanActivateFn = async (_route, { url }) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.restoreSession();

  return (
    auth.user() !== null ||
    new RedirectCommand(router.parseUrl('/login'), {
      replaceUrl: true,
      state: { returnUrl: url } satisfies LoginState,
    })
  );
};

export const signedOutGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.restoreSession();

  return auth.user() === null || router.parseUrl('/tickets');
};
