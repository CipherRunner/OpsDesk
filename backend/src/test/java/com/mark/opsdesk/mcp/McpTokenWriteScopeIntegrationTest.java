package com.mark.opsdesk.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.mark.opsdesk.user.Role;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Same settings as {@link McpWriteToolsIntegrationTest}, so both share one application context. */
@SpringBootTest(
		webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
		properties = "opsdesk.mcp.write-enabled=true"
)
class McpTokenWriteScopeIntegrationTest extends McpIntegrationTestBase {

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private long ticketId;

	@BeforeEach
	void setUp() throws Exception {
		createTestUser("agent", Role.AGENT);
		createTestUser("requester", Role.REQUESTER);
		ticketId = createTicketOverRest(login("requester"), "Printer is offline");
	}

	/** Goes through the published list, so a new write tool without the scope check fails here. */
	@Test
	void readTokenCannotCallAnyToolThatChangesData() throws Exception {
		McpSession session = openSessionWithToken(createMcpToken("agent", "READ"));

		List<String> checked = new ArrayList<>();
		for (JsonNode tool : send(session, "tools/list", Map.of()).path("result").path("tools")) {
			if (!tool.path("annotations").path("readOnlyHint").asBoolean()) {
				String name = tool.path("name").asText();
				assertThat(callToolError(session, name, Map.of())).as(name).isEqualTo("This MCP token is read-only");
				checked.add(name);
			}
		}
		assertThat(checked).containsExactlyInAnyOrder("create_ticket", "add_comment", "update_ticket");

		callToolError(session, "update_ticket", Map.of("ticketId", ticketId, "status", "CLOSED"));
		assertThat(callToolOk(session, "get_ticket", Map.of("ticketId", ticketId))
				.path("ticket").path("status").asText()).isEqualTo("OPEN");
	}

	@Test
	void writeTokenChangesTicketAndAuditNamesTheOwner() throws Exception {
		McpSession session = openSessionWithToken(createMcpToken("agent", "WRITE"));

		callToolOk(session, "update_ticket", Map.of("ticketId", ticketId, "status", "IN_PROGRESS"));

		JsonNode change = callToolOk(session, "get_ticket", Map.of("ticketId", ticketId)).path("auditEntries").path(1);
		assertThat(change.path("action").asText()).isEqualTo("STATUS_CHANGED");
		assertThat(change.path("actorUsername").asText()).isEqualTo("agent");
	}

	@Test
	void writeTokenHasNoMoreRightsThanItsOwner() throws Exception {
		McpSession requester = openSessionWithToken(createMcpToken("requester", "WRITE"));
		assertThat(callToolError(requester, "update_ticket", Map.of("ticketId", ticketId, "status", "CLOSED")))
				.isEqualTo("Access denied");

		McpSession agent = openSessionWithToken(createMcpToken("agent", "WRITE"));
		callToolOk(agent, "update_ticket", Map.of("ticketId", ticketId, "priority", "HIGH"));
		jdbcTemplate.update("update users set role = 'REQUESTER' where username = 'agent'");
		assertThat(callToolError(agent, "update_ticket", Map.of("ticketId", ticketId, "priority", "LOW")))
				.isEqualTo("Access denied");
	}
}
