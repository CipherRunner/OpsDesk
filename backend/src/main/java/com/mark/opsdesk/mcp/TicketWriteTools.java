package com.mark.opsdesk.mcp;

import com.mark.opsdesk.ticket.TicketCommentService;
import com.mark.opsdesk.ticket.TicketPriority;
import com.mark.opsdesk.ticket.TicketService;
import com.mark.opsdesk.ticket.TicketStatus;
import com.mark.opsdesk.ticket.dto.CreateTicketCommentRequest;
import com.mark.opsdesk.ticket.dto.CreateTicketRequest;
import com.mark.opsdesk.ticket.dto.TicketCommentResponse;
import com.mark.opsdesk.ticket.dto.TicketResponse;
import com.mark.opsdesk.ticket.dto.UpdateTicketRequest;
import org.springaicommunity.mcp.annotation.McpTool;
import org.springaicommunity.mcp.annotation.McpToolParam;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Tools that change data. Without the flag the bean does not exist, so the tools are neither listed
 * nor callable.
 */
@Component
@ConditionalOnProperty(prefix = "opsdesk.mcp", name = "write-enabled", havingValue = "true")
public class TicketWriteTools {

	private final TicketService ticketService;
	private final TicketCommentService ticketCommentService;
	private final McpToolSupport support;

	public TicketWriteTools(
			TicketService ticketService,
			TicketCommentService ticketCommentService,
			McpToolSupport support
	) {
		this.ticketService = ticketService;
		this.ticketCommentService = ticketCommentService;
		this.support = support;
	}

	@McpTool(
			name = "create_ticket",
			description = "Create a ticket on behalf of the current user. It starts with status OPEN. "
					+ "Admins and requesters may create tickets; agents may not.",
			annotations = @McpTool.McpAnnotations(
					title = "Create ticket", destructiveHint = false, openWorldHint = false)
	)
	public TicketResponse createTicket(
			@McpToolParam(description = "Short summary, up to 255 characters.")
			String title,
			@McpToolParam(description = "Full description of the problem or request.")
			String description,
			@McpToolParam(description = "One of: LOW, MEDIUM, HIGH, URGENT.")
			TicketPriority priority,
			@McpToolParam(required = false, description = "Username of an admin or agent to assign the ticket to. "
					+ "Omit to leave it unassigned.")
			String assignedTo
	) {
		return support.callWrite("create_ticket", () -> ticketService.createTicket(
				support.validated(new CreateTicketRequest(title, description, priority, assignedTo))));
	}

	@McpTool(
			name = "add_comment",
			description = "Add a comment to a ticket as the current user. "
					+ "Everyone who can see the ticket can see the comment. Comments cannot be edited or deleted.",
			annotations = @McpTool.McpAnnotations(
					title = "Add comment", destructiveHint = false, openWorldHint = false)
	)
	public TicketCommentResponse addComment(
			@McpToolParam(description = "Numeric ticket id.")
			Long ticketId,
			@McpToolParam(description = "Comment text, up to 2000 characters.")
			String content
	) {
		return support.callWrite("add_comment", () -> ticketCommentService.addComment(
				support.requireTicketId(ticketId),
				support.validated(new CreateTicketCommentRequest(content))
		));
	}

	@McpTool(
			name = "update_ticket",
			description = "Change the status, priority and/or assignee of a ticket in one call. Pass only the fields "
					+ "to change, at least one. Either all changes are applied or none. Only admins and agents may "
					+ "call this. Allowed status moves: OPEN to IN_PROGRESS, RESOLVED or CLOSED; IN_PROGRESS to "
					+ "OPEN, RESOLVED or CLOSED; RESOLVED to IN_PROGRESS or CLOSED; CLOSED to OPEN.",
			annotations = @McpTool.McpAnnotations(
					title = "Update ticket", destructiveHint = true, idempotentHint = true, openWorldHint = false)
	)
	public TicketResponse updateTicket(
			@McpToolParam(description = "Numeric ticket id.")
			Long ticketId,
			@McpToolParam(required = false, description = "New status. One of: OPEN, IN_PROGRESS, RESOLVED, CLOSED. "
					+ "Must be in the ticket's allowedStatusTransitions.")
			TicketStatus status,
			@McpToolParam(required = false, description = "New priority. One of: LOW, MEDIUM, HIGH, URGENT.")
			TicketPriority priority,
			@McpToolParam(required = false, description = "Username of the new assignee, an admin or agent "
					+ "(see list_assignable_users). Removing an assignee is not supported.")
			String assignedTo
	) {
		return support.callWrite("update_ticket", () -> ticketService.updateTicket(
				support.requireTicketId(ticketId),
				support.validated(new UpdateTicketRequest(status, priority, assignedTo))
		));
	}
}
