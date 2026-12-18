package com.mark.opsdesk.ticket.dto;

import com.mark.opsdesk.ticket.TicketPriority;
import com.mark.opsdesk.ticket.TicketStatus;
import jakarta.validation.constraints.Size;

/**
 * Partial update: a {@code null} field is left unchanged.
 */
public record UpdateTicketRequest(
		TicketStatus status,

		TicketPriority priority,

		@Size(min = 1, max = 255)
		String assignedTo
) {
}
