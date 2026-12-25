package com.mark.opsdesk.mcp.token.dto;

import java.util.List;

/** The user's tokens plus the server settings needed to create another one. */
public record McpTokenListResponse(
		List<McpTokenResponse> tokens,
		long defaultExpirationDays,
		long maxExpirationDays,
		boolean writeEnabled
) {
}
