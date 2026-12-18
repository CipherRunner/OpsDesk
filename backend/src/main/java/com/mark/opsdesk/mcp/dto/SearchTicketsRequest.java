package com.mark.opsdesk.mcp.dto;

import com.mark.opsdesk.ticket.TicketPriority;
import com.mark.opsdesk.ticket.TicketStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public record SearchTicketsRequest(
		TicketStatus status,

		TicketPriority priority,

		@Min(0)
		int page,

		@Min(1)
		@Max(100)
		int size
) {
}
