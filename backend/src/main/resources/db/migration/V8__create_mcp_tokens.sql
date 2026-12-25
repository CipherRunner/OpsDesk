-- Personal tokens for MCP clients. Only the SHA-256 of a token is stored. Revoked and
-- expired rows are kept, so the owner can still see when a token was last used.
CREATE TABLE mcp_tokens (
	id BIGSERIAL PRIMARY KEY,
	user_id BIGINT NOT NULL,
	name VARCHAR(100) NOT NULL,
	scope VARCHAR(16) NOT NULL,
	token_hash VARCHAR(64) NOT NULL,
	created_at TIMESTAMP(6) WITH TIME ZONE NOT NULL,
	expires_at TIMESTAMP(6) WITH TIME ZONE NOT NULL,
	last_used_at TIMESTAMP(6) WITH TIME ZONE,
	revoked_at TIMESTAMP(6) WITH TIME ZONE,
	CONSTRAINT uk_mcp_tokens_token_hash UNIQUE (token_hash),
	CONSTRAINT chk_mcp_tokens_scope CHECK (scope IN ('READ', 'WRITE')),
	CONSTRAINT fk_mcp_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX idx_mcp_tokens_user ON mcp_tokens (user_id);
