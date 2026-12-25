package com.mark.opsdesk.user;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

/**
 * Issues, rotates and revokes refresh tokens. Each token works once; presenting a used one again
 * means two parties hold it, so the whole login is revoked.
 */
@Service
public class RefreshTokenService {

	private static final Logger log = LoggerFactory.getLogger(RefreshTokenService.class);
	private static final int TOKEN_BYTES = 32;

	private final AuthSessionRepository sessionRepository;
	private final RefreshTokenRepository tokenRepository;
	private final UserRepository userRepository;
	private final Duration expiration;
	private final SecureRandom secureRandom = new SecureRandom();

	public RefreshTokenService(
			AuthSessionRepository sessionRepository,
			RefreshTokenRepository tokenRepository,
			UserRepository userRepository,
			@Value("${opsdesk.security.refresh-token.expiration:P7D}") Duration expiration
	) {
		this.sessionRepository = sessionRepository;
		this.tokenRepository = tokenRepository;
		this.userRepository = userRepository;
		this.expiration = expiration;
	}

	/** Result of a successful rotation: the new raw token and the user as stored right now. */
	record Rotation(String refreshToken, User user) {
	}

	/** Starts a new session for a user who has just logged in and returns its first raw token. */
	@Transactional
	public String startSession(User user) {
		return issue(sessionRepository.save(new AuthSession(user)), Instant.now());
	}

	/**
	 * Exchanges a token for a new one. An invalid token yields an empty result, not an exception:
	 * an exception would roll back the revocation made when reuse is detected.
	 */
	@Transactional
	Optional<Rotation> rotate(String rawToken) {
		String hash = hash(rawToken);
		AuthSession session = lockSession(hash).orElse(null);
		if (session == null || session.isRevoked()) {
			return Optional.empty();
		}

		RefreshToken token = tokenRepository.findByTokenHash(hash).orElse(null);
		if (token == null) {
			return Optional.empty();
		}

		Instant now = Instant.now();
		if (token.isUsed()) {
			log.warn("Refresh token reuse detected, revoking session {}", session.getId());
			session.revoke(now);
			return Optional.empty();
		}
		if (token.isExpired(now)) {
			return Optional.empty();
		}

		token.markUsed(now);
		String nextToken = issue(session, now);
		return userRepository.findById(session.getUser().getId())
				.map(user -> new Rotation(nextToken, user));
	}

	/** Revokes the session the token belongs to. Unknown tokens are ignored. */
	@Transactional
	public void revokeSession(String rawToken) {
		lockSession(hash(rawToken)).ifPresent(session -> session.revoke(Instant.now()));
	}

	@Scheduled(cron = "${opsdesk.security.refresh-token.cleanup-cron:0 0 3 * * *}")
	@Transactional
	public void deleteExpired() {
		int tokens = tokenRepository.deleteExpired(Instant.now());
		int sessions = sessionRepository.deleteWithoutTokens();
		log.info("Deleted {} expired refresh tokens and {} finished sessions", tokens, sessions);
	}

	private Optional<AuthSession> lockSession(String tokenHash) {
		return tokenRepository.findSessionIdByTokenHash(tokenHash)
				.flatMap(sessionRepository::findByIdForUpdate);
	}

	private String issue(AuthSession session, Instant now) {
		byte[] bytes = new byte[TOKEN_BYTES];
		secureRandom.nextBytes(bytes);
		String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		tokenRepository.save(new RefreshToken(session, hash(rawToken), now.plus(expiration)));
		return rawToken;
	}

	/**
	 * A fast hash is enough here: unlike a password, the input is 256 random bits and cannot be
	 * guessed from the hash.
	 */
	static String hash(String rawToken) {
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256").digest(rawToken.getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(digest);
		} catch (NoSuchAlgorithmException exception) {
			throw new IllegalStateException("SHA-256 is not available", exception);
		}
	}
}
