import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { getApiErrorMessage } from '../api/api-error';
import { TicketsApi, type Ticket, type TicketFilters } from '../api/tickets-api';
import { Pagination } from '../components/tickets/pagination';
import { TicketTable } from '../components/tickets/ticket-table';
import { EnumLabelPipe, TICKET_PRIORITIES, TICKET_STATUSES } from '../domain/ticket';

const PAGE_SIZE = 20;

/** Unknown values are treated as "All" rather than sent to the API. */
function readOption<T extends string>(options: readonly T[], value: string | undefined): T | '' {
  return options.find((option) => option === value) ?? '';
}

/** The URL shows pages 1-based for people; the API counts from 0. */
function readPage(value: string | undefined): number {
  const page = Number(value);

  return Number.isInteger(page) && page >= 1 ? page - 1 : 0;
}

/** Filters live in the query string so a filtered queue survives reload and can be shared. */
@Component({
  selector: 'app-tickets-page',
  imports: [EnumLabelPipe, Pagination, RouterLink, TicketTable],
  templateUrl: './tickets-page.html',
})
export class TicketsPage {
  private readonly router = inject(Router);

  /** Query parameters, bound by the router. */
  readonly status = input<string>();
  readonly priority = input<string>();
  readonly page = input<string>();

  protected readonly statuses = TICKET_STATUSES;
  protected readonly priorities = TICKET_PRIORITIES;

  protected readonly filters = computed<TicketFilters>(() => ({
    status: readOption(TICKET_STATUSES, this.status()),
    priority: readOption(TICKET_PRIORITIES, this.priority()),
    page: readPage(this.page()),
    size: PAGE_SIZE,
  }));

  protected readonly tickets = inject(TicketsApi).tickets(this.filters);
  protected readonly error = computed(() => {
    const error = this.tickets.error();

    return error ? getApiErrorMessage(error, 'Failed to load tickets.') : '';
  });

  protected changeFilter(name: 'status' | 'priority', value: string): void {
    // A new filter means a new result set, so always start from its first page.
    this.updateUrl({ [name]: value || null, page: null });
  }

  protected changePage(page: number): void {
    this.updateUrl({ page: page > 0 ? page + 1 : null });
  }

  protected openTicket(ticket: Ticket): void {
    void this.router.navigate(['/tickets', ticket.id]);
  }

  /** A null value removes the parameter. */
  private updateUrl(queryParams: Record<string, string | number | null>): void {
    void this.router.navigate(['/tickets'], {
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
