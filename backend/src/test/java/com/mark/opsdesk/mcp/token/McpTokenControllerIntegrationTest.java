package com.mark.opsdesk.mcp.token;

import com.fasterxml.jackson.databind.JsonNode;
import com.mark.opsdesk.IntegrationTestBase;
import com.mark.opsdesk.user.Role;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class McpTokenControllerIntegrationTest extends IntegrationTestBase {

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private String aliceJwt;
	private String bobJwt;

	@BeforeEach
	void setUp() throws Exception {
		createTestUser("alice", Role.AGENT);
		createTestUser("bob", Role.ADMIN);
		aliceJwt = login("alice");
		bobJwt = login("bob");
	}

	@Test
	void createsReadTokenForThirtyDaysByDefault() throws Exception {
		JsonNode created = createToken(aliceJwt, Map.of("name", "  Laptop  "));

		// 32 random bytes are 43 base64url characters.
		assertThat(created.path("token").asText()).matches("opsdesk_mcp_[A-Za-z0-9_-]{43}");
		JsonNode details = created.path("details");
		assertThat(details.path("name").asText()).isEqualTo("Laptop");
		assertThat(details.path("scope").asText()).isEqualTo("READ");
		assertThat(details.path("status").asText()).isEqualTo("ACTIVE");
		assertThat(details.path("lastUsedAt").isNull()).isTrue();
		assertExpiresInDays(details, 30);
	}

	@Test
	void acceptsWriteScopeAndLifetimeUpToTheMaximum() throws Exception {
		JsonNode details = createToken(aliceJwt, Map.of("name", "CI", "scope", "WRITE", "expiresInDays", 90))
				.path("details");

		assertThat(details.path("scope").asText()).isEqualTo("WRITE");
		assertExpiresInDays(details, 90);
	}

	@Test
	void rejectsInvalidRequests() throws Exception {
		create(aliceJwt, Map.of("name", "CI", "expiresInDays", 91))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.message").value("expiresInDays must not exceed 90"));
		create(aliceJwt, Map.of("name", "CI", "expiresInDays", 0)).andExpect(status().isBadRequest());
		create(aliceJwt, Map.of("name", " ")).andExpect(status().isBadRequest());
		create(aliceJwt, Map.of("name", "x".repeat(101))).andExpect(status().isBadRequest());
		create(aliceJwt, Map.of("name", "CI", "scope", "ADMIN")).andExpect(status().isBadRequest());

		assertThat(jdbcTemplate.queryForObject("select count(*) from mcp_tokens", Integer.class)).isZero();
	}

	@Test
	void databaseHoldsOnlyTheHash() throws Exception {
		String token = createToken(aliceJwt, Map.of("name", "Laptop")).path("token").asText();

		Map<String, Object> row = jdbcTemplate.queryForMap("select * from mcp_tokens");
		assertThat(row.get("token_hash")).isEqualTo(McpTokenService.hash(token));
		assertThat(row.toString()).doesNotContain(token.substring(McpTokenService.TOKEN_PREFIX.length()));
	}

	@Test
	void listShowsOwnTokensWithoutTokenOrHash() throws Exception {
		String token = createToken(aliceJwt, Map.of("name", "Laptop")).path("token").asText();
		createToken(bobJwt, Map.of("name", "Bob's token"));

		String body = mockMvc.perform(get("/api/mcp-tokens").header(HttpHeaders.AUTHORIZATION, bearer(aliceJwt)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.tokens.length()").value(1))
				.andExpect(jsonPath("$.tokens[0].name").value("Laptop"))
				.andExpect(jsonPath("$.defaultExpirationDays").value(30))
				.andExpect(jsonPath("$.maxExpirationDays").value(90))
				.andExpect(jsonPath("$.writeEnabled").value(false))
				.andReturn().getResponse().getContentAsString();

		assertThat(body).doesNotContain(token, McpTokenService.hash(token)).doesNotContainIgnoringCase("hash");
	}

	@Test
	void ownerRevokesTokenAndRepeatingItKeepsTheDate() throws Exception {
		long id = createToken(aliceJwt, Map.of("name", "Laptop")).path("details").path("id").asLong();

		revoke(aliceJwt, id).andExpect(status().isNoContent());
		Object revokedAt = jdbcTemplate.queryForMap("select revoked_at from mcp_tokens").get("revoked_at");
		revoke(aliceJwt, id).andExpect(status().isNoContent());

		assertThat(revokedAt).isNotNull();
		assertThat(jdbcTemplate.queryForMap("select revoked_at from mcp_tokens").get("revoked_at"))
				.isEqualTo(revokedAt);
		mockMvc.perform(get("/api/mcp-tokens").header(HttpHeaders.AUTHORIZATION, bearer(aliceJwt)))
				.andExpect(jsonPath("$.tokens[0].status").value("REVOKED"));
	}

	@Test
	void foreignTokenLooksMissingEvenToAnAdmin() throws Exception {
		long id = createToken(aliceJwt, Map.of("name", "Laptop")).path("details").path("id").asLong();

		revoke(bobJwt, id).andExpect(status().isNotFound());
		revoke(bobJwt, 999_999_999L).andExpect(status().isNotFound());

		assertThat(jdbcTemplate.queryForMap("select revoked_at from mcp_tokens").get("revoked_at")).isNull();
	}

	@Test
	void endpointsRequireAuthentication() throws Exception {
		mockMvc.perform(get("/api/mcp-tokens")).andExpect(status().isUnauthorized());
		mockMvc.perform(post("/api/mcp-tokens").contentType(MediaType.APPLICATION_JSON).content("{}"))
				.andExpect(status().isUnauthorized());
		mockMvc.perform(delete("/api/mcp-tokens/1")).andExpect(status().isUnauthorized());
	}

	private ResultActions create(String jwt, Map<String, Object> request) throws Exception {
		return mockMvc.perform(post("/api/mcp-tokens")
				.header(HttpHeaders.AUTHORIZATION, bearer(jwt))
				.contentType(MediaType.APPLICATION_JSON)
				.content(json(request)));
	}

	private JsonNode createToken(String jwt, Map<String, Object> request) throws Exception {
		return objectMapper.readTree(create(jwt, request)
				.andExpect(status().isCreated())
				.andReturn().getResponse().getContentAsString());
	}

	private ResultActions revoke(String jwt, long id) throws Exception {
		return mockMvc.perform(delete("/api/mcp-tokens/{id}", id).header(HttpHeaders.AUTHORIZATION, bearer(jwt)));
	}

	private static void assertExpiresInDays(JsonNode details, int days) {
		assertThat(Instant.parse(details.path("expiresAt").asText()))
				.isCloseTo(Instant.now().plus(Duration.ofDays(days)), within(Duration.ofMinutes(1)));
	}
}
