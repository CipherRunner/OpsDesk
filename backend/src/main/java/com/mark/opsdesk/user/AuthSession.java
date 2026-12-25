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
 * One login. All refresh tokens rotated from that login share it and are revoked with it.
 */
@Entity
@Table(name = "auth_sessions")
class AuthSession extends TimestampedEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "user_id", nullable = false)
	private User user;

	@Column(name = "revoked_at")
	private Instant revokedAt;

	protected AuthSession() {
	}

	AuthSession(User user) {
		this.user = user;
	}

	Long getId() {
		return id;
	}

	User getUser() {
		return user;
	}

	boolean isRevoked() {
		return revokedAt != null;
	}

	void revoke(Instant now) {
		if (revokedAt == null) {
			revokedAt = now;
		}
	}
}
