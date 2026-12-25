package com.mark.opsdesk.user;

import com.mark.opsdesk.common.persistence.TimestampedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * A single-use refresh token. The raw value exists only in the browser's cookie.
 */
@Entity
@Table(name = "refresh_tokens")
class RefreshToken extends TimestampedEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "session_id", nullable = false, updatable = false)
	private AuthSession session;

	@Column(name = "token_hash", nullable = false, updatable = false, length = 64)
	private String tokenHash;

	@Column(name = "expires_at", nullable = false, updatable = false)
	private Instant expiresAt;

	@Column(name = "used_at")
	private Instant usedAt;

	protected RefreshToken() {
	}

	RefreshToken(AuthSession session, String tokenHash, Instant expiresAt) {
		this.session = session;
		this.tokenHash = tokenHash;
		this.expiresAt = expiresAt;
	}

	boolean isUsed() {
		return usedAt != null;
	}

	boolean isExpired(Instant now) {
		return !now.isBefore(expiresAt);
	}

	void markUsed(Instant now) {
		usedAt = now;
	}
}
