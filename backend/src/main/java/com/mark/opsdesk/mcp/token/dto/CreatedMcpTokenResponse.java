package com.mark.opsdesk.mcp.token.dto;

/** The only response that ever contains the raw token. */
public record CreatedMcpTokenResponse(
		String token,
		McpTokenResponse details
) {

	/** Spring logs response bodies with toString() at DEBUG level; keep the secret out of there. */
	@Override
	public String toString() {
		return "CreatedMcpTokenResponse[token=<hidden>, details=" + details + "]";
	}
}
