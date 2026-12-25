package com.mark.opsdesk.mcp.token;

/** What a token may do. It only narrows the owner's rights, it never adds any. */
public enum McpTokenScope {
	READ,
	WRITE
}
