package com.mark.opsdesk.mcp;

import com.mark.opsdesk.common.api.PageResponse;
import com.mark.opsdesk.mcp.dto.SearchTicketsRequest;
import com.mark.opsdesk.mcp.dto.TicketDetailsResponse;
import com.mark.opsdesk.ticket.TicketAuditService;
import com.mark.opsdesk.ticket.TicketCommentService;
import com.mark.opsdesk.ticket.TicketPriority;
import com.mark.opsdesk.ticket.TicketService;
import com.mark.opsdesk.ticket.TicketStatus;
import com.mark.opsdesk.ticket.dto.TicketResponse;
import com.mark.opsdesk.user.UserService;
import com.mark.opsdesk.user.dto.UserResponse;
import org.springaicommunity.mcp.annotation.McpTool;
import org.springaicommunity.mcp.annotation.McpToolParam;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class TicketReadTools {

	private static final int DEFAULT_PAGE_SIZE = 20;

	private final TicketService ticketService;
	private final TicketCommentService ticketCommentService;
	private final TicketAuditService ticketAuditService;
	private final UserService userService;
	private final McpToolSupport support;

	public TicketReadTools(
			TicketService ticketService,
			TicketCommentService ticketCommentService,
			TicketAuditService ticketAuditService,
			UserService userService,
			McpToolSupport support
	) {
		this.ticketService = ticketService;
		this.ticketCommentService = ticketCommentService;
		this.ticketAuditService = ticketAuditService;
		this.userService = userService;
		this.support = support;
	}

	@McpTool(
			name = "search_tickets",
			description = "List service desk tickets, newest first, one page at a time. Requesters only see tickets "
					+ "they created; admins and agents see all tickets. The result has content (the tickets), page, "
					+ "size, totalElements and totalPages.",
			annotations = @McpTool.McpAnnotations(
					title = "Search tickets", readOnlyHint = true, destructiveHint = false, idempotentHint = true,
					openWorldHint = false)
	)
	public PageResponse<TicketResponse> searchTickets(
			@McpToolParam(required = false, description = "Only tickets with this status. "
					+ "One of: OPEN, IN_PROGRESS, RESOLVED, CLOSED. Omit for any status.")
			TicketStatus status,
			@McpToolParam(required = false, description = "Only tickets with this priority. "
					+ "One of: LOW, MEDIUM, HIGH, URGENT. Omit for any priority.")
			TicketPriority priority,
			@McpToolParam(required = false, description = "Zero-based page number. Default 0.")
			Integer page,
			@McpToolParam(required = false, description = "Tickets per page, 1 to 100. Default 20.")
			Integer size
	) {
		return support.call("search_tickets", () -> {
			SearchTicketsRequest request = support.validated(new SearchTicketsRequest(
					status,
					priority,
					page == null ? 0 : page,
					size == null ? DEFAULT_PAGE_SIZE : size
			));
			return PageResponse.from(ticketService.getTickets(
					request.status(),
					request.priority(),
					PageRequest.of(request.page(), request.size(), Sort.by(Sort.Direction.DESC, "createdAt"))
			));
		});
	}

	@McpTool(
			name = "get_ticket",
			description = "Get one ticket with all its comments and its audit trail, both oldest first. "
					+ "ticket.allowedStatusTransitions lists the statuses the ticket can move to next. "
					+ "A ticket the current user may not see is reported as not found.",
			annotations = @McpTool.McpAnnotations(
					title = "Get ticket", readOnlyHint = true, destructiveHint = false, idempotentHint = true,
					openWorldHint = false)
	)
	public TicketDetailsResponse getTicket(
			@McpToolParam(description = "Numeric ticket id.")
			Long ticketId
	) {
		return support.call("get_ticket", () -> {
			Long id = support.requireTicketId(ticketId);
			return new TicketDetailsResponse(
					ticketService.getTicket(id),
					ticketCommentService.getComments(id),
					ticketAuditService.getAuditEntries(id)
			);
		});
	}

	@McpTool(
			name = "list_assignable_users",
			description = "List the users a ticket can be assigned to (roles ADMIN and AGENT). "
					+ "Use the username as assignedTo. Only admins and agents may call this.",
			annotations = @McpTool.McpAnnotations(
					title = "List assignable users", readOnlyHint = true, destructiveHint = false,
					idempotentHint = true, openWorldHint = false)
	)
	public List<UserResponse> listAssignableUsers() {
		return support.call("list_assignable_users", userService::getAssignableUsers);
	}
}
