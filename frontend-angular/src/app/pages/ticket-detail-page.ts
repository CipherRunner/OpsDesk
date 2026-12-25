import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Observable } from 'rxjs';
import { getApiErrorMessage } from '../api/api-error';
import { TicketsApi, type Ticket } from '../api/tickets-api';
import { UsersApi } from '../api/users-api';
import { AuthService } from '../auth/auth.service';
import { CommentForm } from '../components/comments/comment-form';
import { CommentList } from '../components/comments/comment-list';
import { AuditList } from '../components/tickets/audit-list';
import { TicketDetail, type TicketChange, type TicketField } from '../components/tickets/ticket-detail';

function parseTicketId(value: string): number | null {
  const id = Number(value);

  return Number.isInteger(id) && id > 0 ? id : null;
}

function errorText(error: unknown, fallback: string): string {
  return error ? getApiErrorMessage(error, fallback) : '';
}

@Component({
  selector: 'app-ticket-detail-page',
  imports: [AuditList, CommentForm, CommentList, RouterLink, TicketDetail],
  templateUrl: './ticket-detail-page.html',
})
export class TicketDetailPage {
  private readonly api = inject(TicketsApi);

  /** Route parameter, bound by the router. */
  readonly id = input.required<string>();
  private readonly ticketId = computed(() => parseTicketId(this.id()));

  protected readonly canEdit = inject(AuthService).canEditTickets;
  protected readonly ticket = this.api.ticket(this.ticketId);
  protected readonly comments = this.api.comments(this.ticketId);
  protected readonly audit = this.api.audit(this.ticketId);
  protected readonly users = inject(UsersApi).assignableUsers(
    () => this.canEdit() && this.ticketId() !== null,
  );

  protected readonly isLoading = computed(
    () => this.ticket.isLoading() || this.comments.isLoading(),
  );
  protected readonly loadError = computed(() =>
    this.ticketId() === null
      ? 'Invalid ticket id.'
      : errorText(this.ticket.error(), 'Failed to load ticket.') ||
        errorText(this.comments.error(), 'Failed to load comments.'),
  );
  protected readonly auditError = computed(() =>
    errorText(this.audit.error(), 'Failed to load history.'),
  );
  protected readonly usersMessage = computed(() => {
    const message = errorText(this.users.error(), 'Failed to load users.');

    return message && `Assignee list unavailable: ${message}`;
  });

  protected readonly updating = signal<Record<TicketField, boolean>>({
    status: false,
    priority: false,
    assignee: false,
  });
  private readonly updateErrors = signal<Record<TicketField, string>>({
    status: '',
    priority: '',
    assignee: '',
  });
  protected readonly updateError = computed(() => {
    const { status, priority, assignee } = this.updateErrors();

    return status || priority || assignee;
  });

  protected readonly isCommenting = signal(false);
  protected readonly commentError = signal('');

  protected changeTicket(change: TicketChange): void {
    const { field } = change;
    this.setUpdateState(field, true, '');

    this.sendChange(change).subscribe({
      next: (ticket) => {
        this.ticket.set(ticket);
        this.audit.reload();
        this.setUpdateState(field, false, '');
      },
      error: (error: unknown) =>
        this.setUpdateState(field, false, getApiErrorMessage(error, `Failed to update ${field}.`)),
    });
  }

  protected addComment(content: string, form: CommentForm): void {
    this.commentError.set('');
    this.isCommenting.set(true);

    this.api.addComment(this.savedTicket().id, content).subscribe({
      next: (comment) => {
        const comments = this.comments.hasValue() ? this.comments.value() : [];
        this.comments.set([...comments, comment]);
        this.audit.reload();
        this.isCommenting.set(false);
        form.reset();
      },
      error: (error: unknown) => {
        this.commentError.set(getApiErrorMessage(error, 'Failed to add comment.'));
        this.isCommenting.set(false);
      },
    });
  }

  private sendChange(change: TicketChange): Observable<Ticket> {
    const { id } = this.savedTicket();

    switch (change.field) {
      case 'status':
        return this.api.updateStatus(id, change.value);
      case 'priority':
        return this.api.updatePriority(id, change.value);
      case 'assignee':
        return this.api.updateAssignee(id, change.value);
    }
  }

  /** The controls that change a ticket are shown only once it has been loaded. */
  private savedTicket(): Ticket {
    return this.ticket.value() as Ticket;
  }

  private setUpdateState(field: TicketField, isUpdating: boolean, error: string): void {
    this.updating.update((updating) => ({ ...updating, [field]: isUpdating }));
    this.updateErrors.update((errors) => ({ ...errors, [field]: error }));
  }
}
