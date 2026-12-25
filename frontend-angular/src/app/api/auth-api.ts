import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { API_URL } from './api-url';

export type UserRole = 'ADMIN' | 'AGENT' | 'REQUESTER';

export type LoginRequest = {
  username: string;
  password: string;
};

export type CurrentUser = {
  id: number;
  username: string;
  role: UserRole;
};

export type AuthResponse = {
  token: string;
  user: CurrentUser;
};

export const AUTH_URL = `${API_URL}/auth/`;

/** The API requires this header on cookie-authenticated calls as a CSRF defence. */
const cookieRequestOptions = {
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
  timeout: 10_000,
};

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  login(request: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${AUTH_URL}login`, request);
  }

  refresh(): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${AUTH_URL}refresh`, null, cookieRequestOptions);
  }

  /** Revokes the refresh token on the server; only the server can remove its HttpOnly cookie. */
  logout(): Observable<void> {
    return this.http.post<void>(`${AUTH_URL}logout`, null, cookieRequestOptions);
  }
}
