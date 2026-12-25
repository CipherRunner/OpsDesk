import { Component, input, output, signal } from '@angular/core';
import type { McpToken, McpTokenStatus } from '../../api/mcp-tokens-api';
import { DateTimePipe } from '../../domain/date-time.pipe';
import { EnumLabelPipe } from '../../domain/ticket';

@Component({
  selector: 'app-mcp-token-table',
  imports: [DateTimePipe, EnumLabelPipe],
  styles: ':host { display: contents }',
  templateUrl: './mcp-token-table.html',
})
export class McpTokenTable {
  readonly tokens = input.required<McpToken[]>();
  readonly isRevoking = input(false);
  readonly revoke = output<McpToken>();

  protected readonly confirmingId = signal<number | null>(null);
  protected readonly statusClasses: Record<McpTokenStatus, string> = {
    ACTIVE: 'status-resolved',
    EXPIRED: 'status-closed',
    REVOKED: 'priority-urgent',
  };

  protected confirmRevoke(token: McpToken): void {
    this.revoke.emit(token);
    this.confirmingId.set(null);
  }
}
