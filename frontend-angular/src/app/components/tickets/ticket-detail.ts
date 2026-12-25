import { Component, computed, input, output } from '@angular/core';
import type { Ticket, TicketPriority, TicketStatus } from '../../api/tickets-api';
import type { User } from '../../api/users-api';
import { DateTimePipe } from '../../domain/date-time.pipe';
import { EnumLabelPipe, TICKET_PRIORITIES } from '../../domain/ticket';
import { PriorityBadge, TicketStatusBadge } from './badges';

export type TicketChange =
  | { field: 'status'; value: TicketStatus }
  | { field: 'priority'; value: TicketPriority }
  | { field: 'assignee'; value: string };

export type TicketField = TicketChange['field'];

@Component({
  selector: 'app-ticket-detail',
  imports: [DateTimePipe, EnumLabelPipe, PriorityBadge, TicketStatusBadge],
  styles: ':host { display: contents }',
  templateUrl: './ticket-detail.html',
})
export class TicketDetail {
  readonly ticket = input.required<Ticket>();
  readonly canEdit = input.required<boolean>();
  readonly assigneeOptions = input.required<User[]>();
  /** Fields whose change has been sent and not answered yet. */
  readonly updating = input.required<Record<TicketField, boolean>>();
  readonly usersUnavailableMessage = input('');
  readonly ticketChange = output<TicketChange>();

  protected readonly priorities = TICKET_PRIORITIES;
  protected readonly statusOptions = computed<TicketStatus[]>(() => [
    this.ticket().status,
    ...this.ticket().allowedStatusTransitions,
  ]);
  protected readonly isAssigneeListed = computed(() =>
    this.assigneeOptions().some((user) => user.username === this.ticket().assignedTo),
  );

  protected changeStatus(select: HTMLSelectElement): void {
    const value = takeChoice(select, this.ticket().status) as TicketStatus;
    this.ticketChange.emit({ field: 'status', value });
  }

  protected changePriority(select: HTMLSelectElement): void {
    const value = takeChoice(select, this.ticket().priority) as TicketPriority;
    this.ticketChange.emit({ field: 'priority', value });
  }

  protected changeAssignee(select: HTMLSelectElement): void {
    const value = takeChoice(select, this.ticket().assignedTo ?? '');
    this.ticketChange.emit({ field: 'assignee', value });
  }
}

/**
 * Reads the choice and puts the select back to the saved value. The new value appears once the
 * server has confirmed it, so the page never shows a value the server rejected.
 */
function takeChoice(select: HTMLSelectElement, savedValue: string): string {
  const choice = select.value;
  select.value = savedValue;

  return choice;
}
