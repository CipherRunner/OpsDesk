import { Component, input } from '@angular/core';
import type { TicketAuditEntry } from '../../api/tickets-api';
import { DateTimePipe } from '../../domain/date-time.pipe';
import { formatEnumLabel } from '../../domain/ticket';

@Component({
  selector: 'app-audit-list',
  imports: [DateTimePipe],
  styles: ':host { display: contents }',
  template: `
    @if (entries().length === 0) {
      <div class="empty-state compact">
        <h2>No history yet</h2>
      </div>
    } @else {
      <ul class="comment-list">
        @for (entry of entries(); track entry.id) {
          <li class="comment-item audit-item">
            <div class="comment-meta">
              <span
                ><strong>{{ entry.actorUsername }}</strong> {{ describe(entry) }}</span
              >
              <span>{{ entry.createdAt | dateTime }}</span>
            </div>
          </li>
        }
      </ul>
    }
  `,
})
export class AuditList {
  readonly entries = input.required<TicketAuditEntry[]>();

  protected describe(entry: TicketAuditEntry): string {
    const from = entry.oldValue ? formatEnumLabel(entry.oldValue) : null;
    const to = entry.newValue ? formatEnumLabel(entry.newValue) : null;

    switch (entry.action) {
      case 'TICKET_CREATED':
        return 'created the ticket';
      case 'COMMENT_ADDED':
        return 'added a comment';
      case 'STATUS_CHANGED':
        return `changed status from ${from} to ${to}`;
      case 'PRIORITY_CHANGED':
        return `changed priority from ${from} to ${to}`;
      case 'ASSIGNEE_CHANGED':
        return entry.oldValue
          ? `reassigned from ${entry.oldValue} to ${entry.newValue}`
          : `assigned to ${entry.newValue}`;
      default:
        return formatEnumLabel(entry.action);
    }
  }
}
