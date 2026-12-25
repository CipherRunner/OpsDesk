import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { getApiErrorMessage } from '../api/api-error';
import { TicketsApi, type CreateTicketRequest } from '../api/tickets-api';
import { TicketForm } from '../components/tickets/ticket-form';

@Component({
  selector: 'app-new-ticket-page',
  imports: [RouterLink, TicketForm],
  template: `
    <section class="page narrow-page">
      <div class="page-header page-header-row">
        <div>
          <p class="eyebrow">Create</p>
          <h1>New ticket</h1>
        </div>

        <a class="text-link" routerLink="/tickets">Back to tickets</a>
      </div>

      <app-ticket-form
        [error]="error()"
        [isSubmitting]="isSubmitting()"
        (ticketSubmit)="create($event)"
      />
    </section>
  `,
})
export class NewTicketPage {
  private readonly api = inject(TicketsApi);
  private readonly router = inject(Router);

  protected readonly error = signal('');
  protected readonly isSubmitting = signal(false);

  protected create(request: CreateTicketRequest): void {
    this.error.set('');
    this.isSubmitting.set(true);

    this.api.create(request).subscribe({
      next: (ticket) => void this.router.navigate(['/tickets', ticket.id]),
      error: (error: unknown) => {
        this.error.set(getApiErrorMessage(error, 'Failed to create ticket.'));
        this.isSubmitting.set(false);
      },
    });
  }
}
