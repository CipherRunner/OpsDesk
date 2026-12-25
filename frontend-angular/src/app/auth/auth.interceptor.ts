import { HttpErrorResponse, type HttpInterceptorFn, type HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, of, switchMap, throwError } from 'rxjs';
import { AUTH_URL } from '../api/auth-api';
import { AuthService } from './auth.service';

function withToken(request: HttpRequest<unknown>, token: string | null) {
  return token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 401;
}

/**
 * Adds the access token. A 401 on an ordinary call usually means the token has expired: refresh it
 * and repeat the call once. If the refresh fails or the repeated call is rejected too, the session
 * is over and the app returns to the login page.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const sentToken = auth.getToken();

  return next(withToken(request, sentToken)).pipe(
    catchError((error: unknown) => {
      if (!isUnauthorized(error) || request.url.startsWith(AUTH_URL)) {
        return throwError(() => error);
      }

      const currentToken = auth.getToken();

      if (!currentToken) {
        auth.clearSession();
        return throwError(() => error);
      }

      // Another call may have refreshed the token while this one was on its way.
      const tokenReady = currentToken === sentToken ? from(auth.refresh()) : of(undefined);

      return tokenReady.pipe(
        catchError(() => throwError(() => error)),
        switchMap(() => next(withToken(request, auth.getToken()))),
        catchError((finalError: unknown) => {
          if (isUnauthorized(finalError)) {
            auth.clearSession();
          }

          return throwError(() => finalError);
        }),
      );
    }),
  );
};
