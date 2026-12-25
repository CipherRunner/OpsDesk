import { Component, input } from '@angular/core';
import type { TicketPriority, TicketStatus } from '../../api/tickets-api';
import { EnumLabelPipe } from '../../domain/ticket';

@Component({
  selector: 'app-ticket-status-badge',
  imports: [EnumLabelPipe],
  template: '{{ status() | enumLabel }}',
  host: { '[class]': '"badge status-" + status().toLowerCase().replace("_", "-")' },
})
export class TicketStatusBadge {
  readonly status = input.required<TicketStatus>();
}

@Component({
  selector: 'app-priority-badge',
  imports: [EnumLabelPipe],
  template: '{{ priority() | enumLabel }}',
  host: { '[class]': '"badge priority-" + priority().toLowerCase()' },
})
export class PriorityBadge {
  readonly priority = input.required<TicketPriority>();
}
