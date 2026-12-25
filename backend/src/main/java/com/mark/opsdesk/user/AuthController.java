package com.mark.opsdesk.user;

import com.mark.opsdesk.common.exception.ForbiddenException;
import com.mark.opsdesk.user.dto.AuthResponse;
import com.mark.opsdesk.user.dto.CurrentUserResponse;
import com.mark.opsdesk.user.dto.LoginRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class AuthController {

	/**
	 * CSRF defence for the two endpoints authenticated by a cookie. A cross-origin page cannot add
	 * a custom header without a CORS preflight, and this application allows no foreign origin.
	 */
	private static final String CSRF_HEADER = "X-Requested-With";

	private final AuthService authService;
	private final UserService userService;
	private final RefreshTokenCookie refreshTokenCookie;

	AuthController(AuthService authService, UserService userService, RefreshTokenCookie refreshTokenCookie) {
		this.authService = authService;
		this.userService = userService;
		this.refreshTokenCookie = refreshTokenCookie;
	}

	@PostMapping("/auth/login")
	public AuthResponse login(@Valid @RequestBody LoginRequest request, HttpServletResponse response) {
		return respond(authService.login(request), response);
	}

	@PostMapping("/auth/refresh")
	public AuthResponse refresh(
			@RequestHeader(name = CSRF_HEADER, required = false) String csrfHeader,
			@CookieValue(name = RefreshTokenCookie.NAME, required = false) String refreshToken,
			HttpServletResponse response
	) {
		requireCsrfHeader(csrfHeader);
		// Stays on the response if the refresh fails; replaced by the new cookie if it succeeds.
		response.setHeader(HttpHeaders.SET_COOKIE, refreshTokenCookie.clear());
		return respond(authService.refresh(refreshToken), response);
	}

	@PostMapping("/auth/logout")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void logout(
			@RequestHeader(name = CSRF_HEADER, required = false) String csrfHeader,
			@CookieValue(name = RefreshTokenCookie.NAME, required = false) String refreshToken,
			HttpServletResponse response
	) {
		requireCsrfHeader(csrfHeader);
		authService.logout(refreshToken);
		response.setHeader(HttpHeaders.SET_COOKIE, refreshTokenCookie.clear());
	}

	@GetMapping("/me")
	public CurrentUserResponse getCurrentUser() {
		return userService.getCurrentUser();
	}

	private AuthResponse respond(AuthService.IssuedTokens tokens, HttpServletResponse response) {
		response.setHeader(HttpHeaders.SET_COOKIE, refreshTokenCookie.create(tokens.refreshToken()));
		return tokens.response();
	}

	private void requireCsrfHeader(String value) {
		if (value == null || value.isBlank()) {
			throw new ForbiddenException("Missing " + CSRF_HEADER + " header");
		}
	}
}
