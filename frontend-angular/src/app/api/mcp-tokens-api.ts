import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { API_URL } from './api-url';

export type McpTokenScope = 'READ' | 'WRITE';

export type McpTokenStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

export type McpToken = {
  id: number;
  name: string;
  scope: McpTokenScope;
  status: McpTokenStatus;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};

export type McpTokenList = {
  tokens: McpToken[];
  defaultExpirationDays: number;
  maxExpirationDays: number;
  writeEnabled: boolean;
};

export type CreateMcpTokenRequest = {
  name: string;
  scope: McpTokenScope;
  expiresInDays: number;
};

export type CreatedMcpToken = {
  /** The full token. The server never returns it again. */
  token: string;
  details: McpToken;
};

const MCP_TOKENS_URL = `${API_URL}/mcp-tokens`;

@Injectable({ providedIn: 'root' })
export class McpTokensApi {
  private readonly http = inject(HttpClient);

  /** Call it from an injection context, such as a component field. */
  tokens() {
    return httpResource<McpTokenList>(() => MCP_TOKENS_URL);
  }

  create(request: CreateMcpTokenRequest): Observable<CreatedMcpToken> {
    return this.http.post<CreatedMcpToken>(MCP_TOKENS_URL, request);
  }

  revoke(id: number): Observable<void> {
    return this.http.delete<void>(`${MCP_TOKENS_URL}/${id}`);
  }
}
