package com.mark.opsdesk.mcp.dto;

import com.mark.opsdesk.ticket.dto.TicketAuditEntryResponse;
import com.mark.opsdesk.ticket.dto.TicketCommentResponse;
import com.mark.opsdesk.ticket.dto.TicketResponse;

import java.util.List;

public record TicketDetailsResponse(
		TicketResponse ticket,
		List<TicketCommentResponse> comments,
		List<TicketAuditEntryResponse> auditEntries
) {
}
