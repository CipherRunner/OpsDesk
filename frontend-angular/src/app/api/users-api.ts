import { httpResource } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { API_URL } from './api-url';
import type { UserRole } from './auth-api';

export type User = {
  id: number;
  username: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
};

@Injectable({ providedIn: 'root' })
export class UsersApi {
  /** Call it from an injection context, such as a component field. */
  assignableUsers(enabled: () => boolean) {
    return httpResource<User[]>(() => (enabled() ? `${API_URL}/users/assignable` : undefined));
  }
}
