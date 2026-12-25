import { Component, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { getApiErrorMessage } from '../api/api-error';
import {
  McpTokensApi,
  type CreatedMcpToken,
  type CreateMcpTokenRequest,
  type McpToken,
} from '../api/mcp-tokens-api';
import { McpTokenForm } from '../components/mcp-tokens/mcp-token-form';
import { McpTokenTable } from '../components/mcp-tokens/mcp-token-table';
import { NewTokenPanel } from '../components/mcp-tokens/new-token-panel';

@Component({
  selector: 'app-mcp-tokens-page',
  imports: [McpTokenForm, McpTokenTable, NewTokenPanel],
  templateUrl: './mcp-tokens-page.html',
})
export class McpTokensPage {
  private readonly api = inject(McpTokensApi);

  protected readonly tokens = this.api.tokens();
  protected readonly loadError = computed(() => {
    const error = this.tokens.error();

    return error ? getApiErrorMessage(error, 'Failed to load tokens.') : '';
  });

  /** The raw token stays in this component only: no browser storage and no shared service. */
  protected readonly created = signal<CreatedMcpToken | null>(null);
  protected readonly createError = signal('');
  protected readonly isCreating = signal(false);

  protected readonly revokeError = signal('');
  protected readonly isRevoking = signal(false);

  protected create(request: CreateMcpTokenRequest): void {
    this.createError.set('');
    this.isCreating.set(true);

    this.api
      .create(request)
      .pipe(finalize(() => this.isCreating.set(false)))
      .subscribe({
        next: (created) => {
          this.created.set(created);
          this.tokens.reload();
        },
        error: (error: unknown) =>
          this.createError.set(getApiErrorMessage(error, 'Failed to create token.')),
      });
  }

  protected revoke(token: McpToken): void {
    this.revokeError.set('');
    this.isRevoking.set(true);

    this.api
      .revoke(token.id)
      .pipe(
        finalize(() => {
          this.isRevoking.set(false);
          this.tokens.reload();
        }),
      )
      .subscribe({
        error: (error: unknown) =>
          this.revokeError.set(getApiErrorMessage(error, 'Failed to revoke token.')),
      });
  }
}
