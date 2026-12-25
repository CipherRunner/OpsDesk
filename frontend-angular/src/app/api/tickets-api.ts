import { HttpClient, httpResource } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { API_URL } from './api-url';

export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type Ticket = {
  id: number;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  assignedTo: string | null;
  allowedStatusTransitions: TicketStatus[];
};

export type TicketComment = {
  id: number;
  ticketId: number;
  authorId: number;
  authorUsername: string;
  content: string;
  createdAt: string;
};

export type TicketAuditAction =
  | 'TICKET_CREATED'
  | 'STATUS_CHANGED'
  | 'ASSIGNEE_CHANGED'
  | 'PRIORITY_CHANGED'
  | 'COMMENT_ADDED';

export type TicketAuditEntry = {
  id: number;
  ticketId: number;
  actorId: number;
  actorUsername: string;
  action: TicketAuditAction;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
};

export type TicketFilters = {
  status: TicketStatus | '';
  priority: TicketPriority | '';
  /** Zero-based page index. */
  page: number;
  size: number;
};

export type CreateTicketRequest = {
  title: string;
  description: string;
  priority: TicketPriority;
};

export type PageResponse<T> = {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

const TICKETS_URL = `${API_URL}/tickets`;

/**
 * Reads are resources: they load again when a signal they use changes, and are cancelled together
 * with the component that created them, so call them from an injection context such as a component
 * field. Writes are plain HttpClient calls. A null id means there is nothing to load.
 */
@Injectable({ providedIn: 'root' })
export class TicketsApi {
  private readonly http = inject(HttpClient);

  tickets(filters: () => TicketFilters) {
    return httpResource<PageResponse<Ticket>>(() => {
      const { status, priority, page, size } = filters();

      return {
        url: TICKETS_URL,
        params: { ...(status && { status }), ...(priority && { priority }), page, size },
      };
    });
  }

  ticket(id: () => number | null) {
    return httpResource<Ticket>(() => ticketUrl(id()));
  }

  comments(id: () => number | null) {
    return httpResource<TicketComment[]>(() => ticketUrl(id(), '/comments'));
  }

  audit(id: () => number | null) {
    return httpResource<TicketAuditEntry[]>(() => ticketUrl(id(), '/audit'));
  }

  create(request: CreateTicketRequest): Observable<Ticket> {
    return this.http.post<Ticket>(TICKETS_URL, request);
  }

  updateStatus(id: number, status: TicketStatus): Observable<Ticket> {
    return this.http.patch<Ticket>(`${TICKETS_URL}/${id}/status`, { status });
  }

  updatePriority(id: number, priority: TicketPriority): Observable<Ticket> {
    return this.http.patch<Ticket>(`${TICKETS_URL}/${id}/priority`, { priority });
  }

  updateAssignee(id: number, assignedTo: string): Observable<Ticket> {
    return this.http.patch<Ticket>(`${TICKETS_URL}/${id}/assignee`, { assignedTo });
  }

  addComment(id: number, content: string): Observable<TicketComment> {
    return this.http.post<TicketComment>(`${TICKETS_URL}/${id}/comments`, { content });
  }
}

function ticketUrl(id: number | null, suffix = ''): string | undefined {
  return id === null ? undefined : `${TICKETS_URL}/${id}${suffix}`;
}
