package com.mark.opsdesk.mcp.token;

import com.mark.opsdesk.common.exception.BadRequestException;
import com.mark.opsdesk.common.exception.NotFoundException;
import com.mark.opsdesk.common.exception.UnauthorizedException;
import com.mark.opsdesk.mcp.token.dto.CreateMcpTokenRequest;
import com.mark.opsdesk.mcp.token.dto.CreatedMcpTokenResponse;
import com.mark.opsdesk.mcp.token.dto.McpTokenListResponse;
import com.mark.opsdesk.mcp.token.dto.McpTokenResponse;
import com.mark.opsdesk.security.CurrentUserService;
import com.mark.opsdesk.user.User;
import com.mark.opsdesk.user.UserRepository;
import org.springframework.beans.factory.annotation.Value;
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
import java.util.List;

/** Lets users manage their own MCP tokens. */
@Service
public class McpTokenService {

	/** Makes a leaked token easy to recognise for people and secret scanners. */
	static final String TOKEN_PREFIX = "opsdesk_mcp_";

	private static final int TOKEN_BYTES = 32;

	private final McpTokenRepository tokenRepository;
	private final UserRepository userRepository;
	private final CurrentUserService currentUserService;
	private final Duration defaultExpiration;
	private final Duration maxExpiration;
	private final boolean writeEnabled;
	private final SecureRandom secureRandom = new SecureRandom();

	public McpTokenService(
			McpTokenRepository tokenRepository,
			UserRepository userRepository,
			CurrentUserService currentUserService,
			@Value("${opsdesk.mcp.token.default-expiration:P30D}") Duration defaultExpiration,
			@Value("${opsdesk.mcp.token.max-expiration:P90D}") Duration maxExpiration,
			@Value("${opsdesk.mcp.write-enabled:false}") boolean writeEnabled
	) {
		this.tokenRepository = tokenRepository;
		this.userRepository = userRepository;
		this.currentUserService = currentUserService;
		this.defaultExpiration = requireWholeDays("OPS_DESK_MCP_TOKEN_DEFAULT_TTL", defaultExpiration);
		this.maxExpiration = requireWholeDays("OPS_DESK_MCP_TOKEN_MAX_TTL", maxExpiration);
		this.writeEnabled = writeEnabled;
		if (defaultExpiration.compareTo(maxExpiration) > 0) {
			throw new IllegalStateException(
					"OPS_DESK_MCP_TOKEN_DEFAULT_TTL must not be longer than OPS_DESK_MCP_TOKEN_MAX_TTL");
		}
	}

	private static Duration requireWholeDays(String variable, Duration value) {
		if (value.toDays() < 1 || !value.equals(Duration.ofDays(value.toDays()))) {
			throw new IllegalStateException(variable + " must be a whole number of days, at least P1D");
		}
		return value;
	}

	@Transactional
	public CreatedMcpTokenResponse createToken(CreateMcpTokenRequest request) {
		User owner = userRepository.findByUsername(currentUsername())
				.orElseThrow(() -> new UnauthorizedException("User no longer exists"));
		Instant now = Instant.now();
		String rawToken = generateToken();

		McpToken token = tokenRepository.save(new McpToken(
				owner,
				request.name().trim(),
				request.scope() == null ? McpTokenScope.READ : request.scope(),
				hash(rawToken),
				now.plus(resolveExpiration(request.expiresInDays()))
		));
		return new CreatedMcpTokenResponse(rawToken, toResponse(token, now));
	}

	@Transactional(readOnly = true)
	public McpTokenListResponse getOwnTokens() {
		Instant now = Instant.now();
		List<McpTokenResponse> tokens = tokenRepository
				.findByOwnerUsernameOrderByCreatedAtDescIdDesc(currentUsername())
				.stream()
				.map(token -> toResponse(token, now))
				.toList();
		return new McpTokenListResponse(
				tokens, defaultExpiration.toDays(), maxExpiration.toDays(), writeEnabled);
	}

	/** Foreign tokens answer 404, not 403, so their existence is not disclosed. */
	@Transactional
	public void revokeOwnToken(Long id) {
		tokenRepository.findByIdAndOwnerUsername(id, currentUsername())
				.orElseThrow(() -> new NotFoundException("MCP token not found"))
				.revoke(Instant.now());
	}

	private String currentUsername() {
		return currentUserService.requireCurrentUser().username();
	}

	private Duration resolveExpiration(Integer days) {
		if (days == null) {
			return defaultExpiration;
		}
		if (days > maxExpiration.toDays()) {
			throw new BadRequestException("expiresInDays must not exceed " + maxExpiration.toDays());
		}
		return Duration.ofDays(days);
	}

	private String generateToken() {
		byte[] bytes = new byte[TOKEN_BYTES];
		secureRandom.nextBytes(bytes);
		return TOKEN_PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

	/** A fast hash is enough: 256 random bits cannot be guessed, unlike a password. */
	static String hash(String rawToken) {
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256").digest(rawToken.getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(digest);
		} catch (NoSuchAlgorithmException exception) {
			throw new IllegalStateException("SHA-256 is not available", exception);
		}
	}

	private McpTokenResponse toResponse(McpToken token, Instant now) {
		return new McpTokenResponse(
				token.getId(),
				token.getName(),
				token.getScope(),
				token.statusAt(now),
				token.getCreatedAt(),
				token.getExpiresAt(),
				token.getLastUsedAt(),
				token.getRevokedAt()
		);
	}
}
