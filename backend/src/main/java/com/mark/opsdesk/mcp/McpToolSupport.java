package com.mark.opsdesk.mcp;

import com.mark.opsdesk.common.exception.ApplicationException;
import com.mark.opsdesk.common.exception.BadRequestException;
import jakarta.validation.Validator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.function.Supplier;
import java.util.stream.Collectors;

/**
 * What Spring MVC does around a controller, for MCP tools: request validation and error mapping.
 * The MCP library answers a failed call with the message of the root cause, whatever it is, so only
 * {@link ApplicationException}s, whose messages are written for the caller, may leave a tool.
 */
@Component
class McpToolSupport {

	private static final Logger log = LoggerFactory.getLogger(McpToolSupport.class);

	private final Validator validator;

	McpToolSupport(Validator validator) {
		this.validator = validator;
	}

	<T> T call(String toolName, Supplier<T> action) {
		try {
			return action.get();
		} catch (ApplicationException exception) {
			throw exception;
		} catch (RuntimeException exception) {
			log.error("Unhandled exception in MCP tool {}", toolName, exception);
			// No cause on purpose: the library would report the cause's message to the client.
			throw new IllegalStateException("An unexpected error occurred");
		}
	}

	<T> T validated(T request) {
		String violations = validator.validate(request)
				.stream()
				.map(violation -> violation.getPropertyPath() + " " + violation.getMessage())
				.sorted()
				.collect(Collectors.joining("; "));
		if (!violations.isEmpty()) {
			throw new BadRequestException("Validation failed: " + violations);
		}
		return request;
	}

	Long requireTicketId(Long ticketId) {
		if (ticketId == null) {
			throw new BadRequestException("Validation failed: ticketId is required");
		}
		return ticketId;
	}
}
