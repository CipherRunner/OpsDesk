-- One auth_sessions row per login. Every refresh token issued during that login
-- belongs to it, so revoking the whole chain is a single-row update, and locking
-- this row serializes refresh, reuse detection and logout.
CREATE TABLE auth_sessions (
	id BIGSERIAL PRIMARY KEY,
	user_id BIGINT NOT NULL,
	created_at TIMESTAMP(6) WITH TIME ZONE NOT NULL,
	revoked_at TIMESTAMP(6) WITH TIME ZONE,
	CONSTRAINT fk_auth_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX idx_auth_sessions_user ON auth_sessions (user_id);

-- Only the SHA-256 of a token is stored. Used tokens are kept until they expire:
-- that is how a replay is recognised.
CREATE TABLE refresh_tokens (
	id BIGSERIAL PRIMARY KEY,
	session_id BIGINT NOT NULL,
	token_hash VARCHAR(64) NOT NULL,
	created_at TIMESTAMP(6) WITH TIME ZONE NOT NULL,
	expires_at TIMESTAMP(6) WITH TIME ZONE NOT NULL,
	used_at TIMESTAMP(6) WITH TIME ZONE,
	CONSTRAINT uk_refresh_tokens_token_hash UNIQUE (token_hash),
	CONSTRAINT fk_refresh_tokens_session FOREIGN KEY (session_id) REFERENCES auth_sessions (id) ON DELETE CASCADE
);

CREATE INDEX idx_refresh_tokens_session ON refresh_tokens (session_id);
CREATE INDEX idx_refresh_tokens_expires_at ON refresh_tokens (expires_at);
