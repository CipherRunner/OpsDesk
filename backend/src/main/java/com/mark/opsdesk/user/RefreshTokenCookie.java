package com.mark.opsdesk.user;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Builds the cookie that carries the refresh token. The path keeps the token
 * out of ordinary API calls: only the auth endpoints receive it.
 */
@Component
class RefreshTokenCookie {

	static final String NAME = "opsdesk_refresh";
	private static final String PATH = "/api/auth";

	private final boolean secure;
	private final Duration maxAge;

	RefreshTokenCookie(
			@Value("${opsdesk.security.refresh-token.cookie-secure:true}") boolean secure,
			@Value("${opsdesk.security.refresh-token.expiration:P7D}") Duration maxAge
	) {
		this.secure = secure;
		this.maxAge = maxAge;
	}

	String create(String rawToken) {
		return build(rawToken, maxAge);
	}

	String clear() {
		return build("", Duration.ZERO);
	}

	private String build(String value, Duration age) {
		return ResponseCookie.from(NAME, value)
				.httpOnly(true)
				.secure(secure)
				.sameSite("Strict")
				.path(PATH)
				.maxAge(age)
				.build()
				.toString();
	}
}
