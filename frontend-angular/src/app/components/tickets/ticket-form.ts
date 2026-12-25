import { Component, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import type { CreateTicketRequest, TicketPriority } from '../../api/tickets-api';
import { EnumLabelPipe, TICKET_PRIORITIES } from '../../domain/ticket';
import { notBlank } from '../../domain/validators';

@Component({
  selector: 'app-ticket-form',
  imports: [EnumLabelPipe, ReactiveFormsModule],
  styles: ':host { display: contents }',
  templateUrl: './ticket-form.html',
})
export class TicketForm {
  readonly error = input('');
  readonly isSubmitting = input(false);
  readonly ticketSubmit = output<CreateTicketRequest>();

  protected readonly priorities = TICKET_PRIORITIES;
  protected readonly validationError = signal('');
  protected readonly form = inject(NonNullableFormBuilder).group({
    title: ['', notBlank],
    description: '',
    priority: 'MEDIUM' as TicketPriority,
  });

  protected submit(): void {
    if (this.form.invalid) {
      this.validationError.set('Ticket title is required.');
      return;
    }

    this.validationError.set('');
    const { title, description, priority } = this.form.getRawValue();
    this.ticketSubmit.emit({ title: title.trim(), description: description.trim(), priority });
  }
}
