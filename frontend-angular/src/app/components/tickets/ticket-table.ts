import { Component, input, output } from '@angular/core';
import type { Ticket } from '../../api/tickets-api';
import { DateTimePipe } from '../../domain/date-time.pipe';
import { PriorityBadge, TicketStatusBadge } from './badges';

@Component({
  selector: 'app-ticket-table',
  imports: [DateTimePipe, PriorityBadge, TicketStatusBadge],
  styles: ':host { display: contents }',
  templateUrl: './ticket-table.html',
})
export class TicketTable {
  readonly tickets = input.required<Ticket[]>();
  readonly ticketClick = output<Ticket>();
}
