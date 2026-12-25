package com.mark.opsdesk.user;

import com.mark.opsdesk.IntegrationTestBase;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RefreshTokenIntegrationTest extends IntegrationTestBase {

	private static final String COOKIE = "opsdesk_refresh";

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Autowired
	private RefreshTokenService refreshTokenService;

	@BeforeEach
	void setUpUser() {
		createTestUser("alice", Role.AGENT);
	}

	@Test
	void loginSetsRestrictedCookieAndStoresOnlyTheHash() throws Exception {
		MvcResult result = loginResult();
		String token = refreshCookie(result);

		assertThat(result.getResponse().getHeader(HttpHeaders.SET_COOKIE))
				.contains("HttpOnly", "Secure", "SameSite=Strict", "Path=/api/auth", "Max-Age=604800");
		assertThat(result.getResponse().getContentAsString()).doesNotContain(token);
		assertThat(jdbcTemplate.queryForList("select token_hash from refresh_tokens", String.class))
				.containsExactly(RefreshTokenService.hash(token))
				.doesNotContain(token);
	}

	@Test
	void refreshRotatesTokenAndReturnsWorkingAccessToken() throws Exception {
		String first = refreshCookie(loginResult());

		MvcResult result = refresh(first)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.user.username").value("alice"))
				.andReturn();
		String second = refreshCookie(result);
		String accessToken = objectMapper.readTree(result.getResponse().getContentAsString()).path("token").asText();

		assertThat(second).isNotBlank().isNotEqualTo(first);
		mockMvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, bearer(accessToken)))
				.andExpect(status().isOk());
		refresh(second).andExpect(status().isOk());
	}

	@Test
	void refreshPicksUpRoleChange() throws Exception {
		String token = refreshCookie(loginResult());
		jdbcTemplate.update("update users set role = 'REQUESTER' where username = 'alice'");

		refresh(token).andExpect(status().isOk()).andExpect(jsonPath("$.user.role").value("REQUESTER"));
	}

	@Test
	void expiredTokenIsRejectedAndCookieCleared() throws Exception {
		String token = refreshCookie(loginResult());
		jdbcTemplate.update("update refresh_tokens set expires_at = now() - interval '1 second'");

		refresh(token).andExpect(status().isUnauthorized()).andExpect(cookie().maxAge(COOKIE, 0));
	}

	@Test
	void reuseRevokesTheWholeChainButNotOtherLogins() throws Exception {
		String otherLogin = refreshCookie(loginResult());
		String first = refreshCookie(loginResult());
		String second = refreshCookie(refresh(first).andReturn());

		refresh(first).andExpect(status().isUnauthorized());

		refresh(second).andExpect(status().isUnauthorized());
		refresh(otherLogin).andExpect(status().isOk());
	}

	@Test
	void concurrentUseOfOneTokenSucceedsOnceAndRevokesTheChain() throws Exception {
		String token = refreshCookie(loginResult());
		int attempts = 4;
		CountDownLatch start = new CountDownLatch(1);
		List<Future<MvcResult>> futures = new ArrayList<>();
		List<MvcResult> succeeded = new ArrayList<>();

		try (ExecutorService executor = Executors.newFixedThreadPool(attempts)) {
			for (int i = 0; i < attempts; i++) {
				futures.add(executor.submit(() -> {
					start.await();
					return refresh(token).andReturn();
				}));
			}
			start.countDown();
			for (Future<MvcResult> future : futures) {
				if (future.get().getResponse().getStatus() == 200) {
					succeeded.add(future.get());
				}
			}
		}

		assertThat(succeeded).hasSize(1);
		refresh(refreshCookie(succeeded.getFirst())).andExpect(status().isUnauthorized());
	}

	@Test
	void logoutRevokesTokenOnTheServerWithoutAccessToken() throws Exception {
		String first = refreshCookie(loginResult());
		String second = refreshCookie(refresh(first).andReturn());

		mockMvc.perform(post("/api/auth/logout")
						.header("X-Requested-With", "test")
						.cookie(new Cookie(COOKIE, second)))
				.andExpect(status().isNoContent())
				.andExpect(cookie().maxAge(COOKIE, 0));

		refresh(second).andExpect(status().isUnauthorized());
	}

	@Test
	void logoutWithoutOrWithUnknownCookieSucceeds() throws Exception {
		mockMvc.perform(post("/api/auth/logout").header("X-Requested-With", "test"))
				.andExpect(status().isNoContent());
		mockMvc.perform(post("/api/auth/logout")
						.header("X-Requested-With", "test")
						.cookie(new Cookie(COOKIE, "unknown")))
				.andExpect(status().isNoContent());
	}

	@Test
	void missingOrUnknownTokenIsRejected() throws Exception {
		mockMvc.perform(post("/api/auth/refresh").header("X-Requested-With", "test"))
				.andExpect(status().isUnauthorized());
		refresh("unknown").andExpect(status().isUnauthorized());
	}

	@Test
	void cookieEndpointsRequireCsrfHeader() throws Exception {
		String token = refreshCookie(loginResult());

		mockMvc.perform(post("/api/auth/refresh").cookie(new Cookie(COOKIE, token)))
				.andExpect(status().isForbidden());
		mockMvc.perform(post("/api/auth/logout").cookie(new Cookie(COOKIE, token)))
				.andExpect(status().isForbidden());

		// Neither call touched the session.
		refresh(token).andExpect(status().isOk());
	}

	@Test
	void cleanupDeletesExpiredTokensAndFinishedSessionsOnly() throws Exception {
		refreshCookie(loginResult());
		jdbcTemplate.update("update refresh_tokens set expires_at = now() - interval '1 second'");
		String active = refreshCookie(loginResult());

		refreshTokenService.deleteExpired();

		assertThat(count("refresh_tokens")).isEqualTo(1);
		assertThat(count("auth_sessions")).isEqualTo(1);
		refresh(active).andExpect(status().isOk());
	}

	private MvcResult loginResult() throws Exception {
		return mockMvc.perform(post("/api/auth/login")
						.contentType(MediaType.APPLICATION_JSON)
						.content(json(Map.of("username", "alice", "password", TEST_PASSWORD))))
				.andExpect(status().isOk())
				.andReturn();
	}

	private ResultActions refresh(String token) throws Exception {
		return mockMvc.perform(post("/api/auth/refresh")
				.header("X-Requested-With", "test")
				.cookie(new Cookie(COOKIE, token)));
	}

	private static String refreshCookie(MvcResult result) {
		return result.getResponse().getCookie(COOKIE).getValue();
	}

	private int count(String table) {
		return jdbcTemplate.queryForObject("select count(*) from " + table, Integer.class);
	}
}
