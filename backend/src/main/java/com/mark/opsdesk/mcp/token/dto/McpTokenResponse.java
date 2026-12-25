package com.mark.opsdesk.mcp.token.dto;

import com.mark.opsdesk.mcp.token.McpTokenScope;
import com.mark.opsdesk.mcp.token.McpTokenStatus;

import java.time.Instant;

public record McpTokenResponse(
		Long id,
		String name,
		McpTokenScope scope,
		McpTokenStatus status,
		Instant createdAt,
		Instant expiresAt,
		Instant lastUsedAt,
		Instant revokedAt
) {
}
