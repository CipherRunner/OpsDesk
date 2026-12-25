package com.mark.opsdesk.user;

import com.mark.opsdesk.common.exception.UnauthorizedException;
import com.mark.opsdesk.security.JwtService;
import com.mark.opsdesk.user.dto.AuthResponse;
import com.mark.opsdesk.user.dto.CurrentUserResponse;
import com.mark.opsdesk.user.dto.LoginRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

@Service
public class AuthService {

	private final UserRepository userRepository;
	private final PasswordEncoder passwordEncoder;
	private final JwtService jwtService;
	private final RefreshTokenService refreshTokenService;

	public AuthService(
			UserRepository userRepository,
			PasswordEncoder passwordEncoder,
			JwtService jwtService,
			RefreshTokenService refreshTokenService
	) {
		this.userRepository = userRepository;
		this.passwordEncoder = passwordEncoder;
		this.jwtService = jwtService;
		this.refreshTokenService = refreshTokenService;
	}

	/** The response body plus the raw refresh token, which must only leave the server as a cookie. */
	record IssuedTokens(AuthResponse response, String refreshToken) {
	}

	@Transactional
	public IssuedTokens login(LoginRequest request) {
		User user = userRepository.findByUsername(request.username().trim())
				.orElseThrow(this::invalidCredentials);

		if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
			throw invalidCredentials();
		}

		return issueTokens(user, refreshTokenService.startSession(user));
	}

	/**
	 * Deliberately not transactional: rotation commits on its own, so a revocation caused by token
	 * reuse survives the exception thrown here.
	 */
	public IssuedTokens refresh(String refreshToken) {
		return Optional.ofNullable(refreshToken)
				.flatMap(refreshTokenService::rotate)
				.map(rotation -> issueTokens(rotation.user(), rotation.refreshToken()))
				.orElseThrow(() -> new UnauthorizedException("Session expired, please sign in again"));
	}

	public void logout(String refreshToken) {
		if (refreshToken != null) {
			refreshTokenService.revokeSession(refreshToken);
		}
	}

	private IssuedTokens issueTokens(User user, String refreshToken) {
		CurrentUserResponse currentUser = new CurrentUserResponse(user.getId(), user.getUsername(), user.getRole());
		return new IssuedTokens(new AuthResponse(jwtService.createToken(user), currentUser), refreshToken);
	}

	private UnauthorizedException invalidCredentials() {
		return new UnauthorizedException("Invalid username or password");
	}
}
