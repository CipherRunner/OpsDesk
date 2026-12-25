package com.mark.opsdesk.mcp.token;

import com.mark.opsdesk.security.AuthenticatedUser;
import com.mark.opsdesk.user.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

/**
 * Checks MCP tokens against the database on every request, so revocation, expiry and role changes
 * take effect immediately, including in MCP sessions that are already open.
 */
@Service
class McpTokenAuthenticator {

	private static final Duration LAST_USED_PRECISION = Duration.ofMinutes(1);

	private final McpTokenRepository tokenRepository;

	McpTokenAuthenticator(McpTokenRepository tokenRepository) {
		this.tokenRepository = tokenRepository;
	}

	@Transactional
	Optional<McpTokenAuthentication> authenticate(String rawToken) {
		Instant now = Instant.now();
		return tokenRepository.findByTokenHashWithOwner(McpTokenService.hash(rawToken))
				.filter(token -> token.statusAt(now) == McpTokenStatus.ACTIVE)
				.map(token -> {
					recordUse(token, now);
					User owner = token.getOwner();
					return new McpTokenAuthentication(
							new AuthenticatedUser(owner.getUsername(), owner.getRole()), token.getScope());
				});
	}

	/** Written at most once a minute, so ordinary requests only read. */
	private void recordUse(McpToken token, Instant now) {
		Instant threshold = now.minus(LAST_USED_PRECISION);
		if (token.getLastUsedAt() == null || !token.getLastUsedAt().isAfter(threshold)) {
			tokenRepository.updateLastUsedAt(token.getId(), now, threshold);
		}
	}
}
