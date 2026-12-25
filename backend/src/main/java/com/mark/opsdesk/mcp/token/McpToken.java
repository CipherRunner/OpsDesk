package com.mark.opsdesk.mcp.token;

import com.mark.opsdesk.common.persistence.TimestampedEntity;
import com.mark.opsdesk.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import org.hibernate.annotations.DynamicUpdate;

import java.time.Instant;

/**
 * A long-lived token for an MCP client. The raw value is known only to the client. Updates write
 * only changed columns, so revoking cannot overwrite a concurrent change of {@code lastUsedAt}.
 */
@Entity
@DynamicUpdate
@Table(name = "mcp_tokens")
class McpToken extends TimestampedEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "user_id", nullable = false, updatable = false)
	private User owner;

	@Column(nullable = false, updatable = false, length = 100)
	private String name;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, updatable = false, length = 16)
	private McpTokenScope scope;

	@Column(name = "token_hash", nullable = false, updatable = false, length = 64)
	private String tokenHash;

	@Column(name = "expires_at", nullable = false, updatable = false)
	private Instant expiresAt;

	@Column(name = "last_used_at")
	private Instant lastUsedAt;

	@Column(name = "revoked_at")
	private Instant revokedAt;

	protected McpToken() {
	}

	McpToken(User owner, String name, McpTokenScope scope, String tokenHash, Instant expiresAt) {
		this.owner = owner;
		this.name = name;
		this.scope = scope;
		this.tokenHash = tokenHash;
		this.expiresAt = expiresAt;
	}

	McpTokenStatus statusAt(Instant now) {
		if (revokedAt != null) {
			return McpTokenStatus.REVOKED;
		}
		return now.isBefore(expiresAt) ? McpTokenStatus.ACTIVE : McpTokenStatus.EXPIRED;
	}

	/** Revoking twice keeps the first date. */
	void revoke(Instant now) {
		if (revokedAt == null) {
			revokedAt = now;
		}
	}

	Long getId() {
		return id;
	}

	User getOwner() {
		return owner;
	}

	String getName() {
		return name;
	}

	McpTokenScope getScope() {
		return scope;
	}

	Instant getExpiresAt() {
		return expiresAt;
	}

	Instant getLastUsedAt() {
		return lastUsedAt;
	}

	Instant getRevokedAt() {
		return revokedAt;
	}
}
