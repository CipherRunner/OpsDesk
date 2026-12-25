package com.mark.opsdesk.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.mark.opsdesk.user.Role;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** MCP tokens in the default configuration: opsdesk.mcp.write-enabled is not set. */
@ExtendWith(OutputCaptureExtension.class)
class McpTokenAccessIntegrationTest extends McpIntegrationTestBase {

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private long foreignTicketId;

	@BeforeEach
	void setUp() throws Exception {
		createTestUser("agent", Role.AGENT);
		createTestUser("requester", Role.REQUESTER);
		foreignTicketId = createTicketOverRest(login("requester"), "Printer is offline");
	}

	@Test
	void validTokenCallsToolsAsItsOwner(CapturedOutput output) throws Exception {
		String token = createMcpToken("agent", "READ");
		McpSession session = openSessionWithToken(token);

		assertThat(callToolOk(session, "search_tickets", Map.of()).path("totalElements").asLong()).isEqualTo(1);
		assertThat(output).doesNotContain(token);
	}

	@Test
	void asyncDispatchAfterToolCallStaysAuthenticated() throws Exception {
		McpSession session = openSessionWithToken(createMcpToken("agent", "READ"));
		MvcResult result = perform(session, "tools/call", Map.of("name", "search_tickets", "arguments", Map.of()));

		mockMvc.perform(asyncDispatch(result)).andExpect(status().isOk());
	}

	@Test
	void unknownTokenIsRejected() throws Exception {
		mockMvc.perform(mcpPost(initializeRequest())
						.header(HttpHeaders.AUTHORIZATION, bearer("opsdesk_mcp_" + "A".repeat(43))))
				.andExpect(status().isUnauthorized());
		mockMvc.perform(mcpPost(initializeRequest()).header(HttpHeaders.AUTHORIZATION, bearer("opsdesk_mcp_")))
				.andExpect(status().isUnauthorized());
	}

	@Test
	void expiredTokenIsRejectedInAnOpenSession() throws Exception {
		McpSession session = openSessionWithToken(createMcpToken("agent", "READ"));
		jdbcTemplate.update("update mcp_tokens set expires_at = now() - interval '1 minute'");

		assertUnauthorized(session);
	}

	@Test
	void revokedTokenIsRejectedInAnOpenSessionAndForNewOnes() throws Exception {
		String token = createMcpToken("agent", "READ");
		McpSession session = openSessionWithToken(token);
		callToolOk(session, "search_tickets", Map.of());

		long id = jdbcTemplate.queryForObject("select id from mcp_tokens", Long.class);
		mockMvc.perform(request(HttpMethod.DELETE, "/api/mcp-tokens/{id}", id)
						.header(HttpHeaders.AUTHORIZATION, bearer(login("agent"))))
				.andExpect(status().isNoContent());

		assertUnauthorized(session);
		mockMvc.perform(mcpPost(initializeRequest()).header(HttpHeaders.AUTHORIZATION, bearer(token)))
				.andExpect(status().isUnauthorized());
	}

	@Test
	void tokenIsUselessOutsideTheMcpEndpoint() throws Exception {
		String token = createMcpToken("agent", "WRITE");
		// Proves that the token itself is fine.
		openSessionWithToken(token);

		assertApiUnauthorized(HttpMethod.GET, "/api/me", token);
		assertApiUnauthorized(HttpMethod.GET, "/api/tickets", token);
		assertApiUnauthorized(HttpMethod.POST, "/api/tickets", token);
		assertApiUnauthorized(HttpMethod.POST, "/api/users", token);
		assertApiUnauthorized(HttpMethod.GET, "/api/mcp-tokens", token);
		assertApiUnauthorized(HttpMethod.POST, "/api/mcp-tokens", token);
		assertApiUnauthorized(HttpMethod.DELETE, "/api/mcp-tokens/1", token);
	}

	@Test
	void roleChangeAppliesToTheNextCallInAnOpenSession() throws Exception {
		McpSession session = openSessionWithToken(createMcpToken("agent", "READ"));
		callToolOk(session, "get_ticket", Map.of("ticketId", foreignTicketId));

		jdbcTemplate.update("update users set role = 'REQUESTER' where username = 'agent'");

		assertThat(callToolError(session, "get_ticket", Map.of("ticketId", foreignTicketId)))
				.isEqualTo("Ticket not found");
		assertThat(callToolError(session, "list_assignable_users", Map.of())).isEqualTo("Access denied");
	}

	@Test
	void writeScopeDoesNotBypassTheServerFlag() throws Exception {
		McpSession session = openSessionWithToken(createMcpToken("agent", "WRITE"));

		assertThat(listToolNames(session)).doesNotContain("create_ticket", "add_comment", "update_ticket");
		JsonNode response = callTool(session, "add_comment", Map.of("ticketId", foreignTicketId, "content", "Hi"));
		assertThat(response.has("error")).as(response.toString()).isTrue();
		assertThat(jdbcTemplate.queryForObject("select count(*) from ticket_comments", Integer.class)).isZero();
	}

	@Test
	void lastUseIsWrittenAtMostOnceAMinute() throws Exception {
		McpSession session = openSessionWithToken(createMcpToken("agent", "READ"));
		Instant first = lastUsedAt();
		assertThat(first).isNotNull();

		callToolOk(session, "search_tickets", Map.of());
		assertThat(lastUsedAt()).isEqualTo(first);

		jdbcTemplate.update("update mcp_tokens set last_used_at = now() - interval '5 minutes'");
		callToolOk(session, "search_tickets", Map.of());
		assertThat(lastUsedAt()).isAfterOrEqualTo(first);
	}

	private Instant lastUsedAt() {
		return jdbcTemplate.queryForObject("select last_used_at from mcp_tokens",
				(row, number) -> row.getTimestamp(1) == null ? null : row.getTimestamp(1).toInstant());
	}

	private void assertApiUnauthorized(HttpMethod method, String path, String token) throws Exception {
		mockMvc.perform(request(method, path)
						.header(HttpHeaders.AUTHORIZATION, bearer(token))
						.contentType(MediaType.APPLICATION_JSON)
						.content(json(Map.of(
								"username", "intruder", "password", "password123", "role", "ADMIN",
								"name", "x", "title", "x", "description", "x", "priority", "LOW"))))
				.andExpect(status().isUnauthorized());
	}
}
