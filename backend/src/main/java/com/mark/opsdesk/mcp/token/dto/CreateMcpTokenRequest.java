package com.mark.opsdesk.mcp.token.dto;

import com.mark.opsdesk.mcp.token.McpTokenScope;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * @param scope         READ if omitted
 * @param expiresInDays the configured default if omitted; the maximum is configurable as well
 */
public record CreateMcpTokenRequest(
		@NotBlank
		@Size(max = 100)
		String name,

		McpTokenScope scope,

		@Min(1)
		Integer expiresInDays
) {
}
