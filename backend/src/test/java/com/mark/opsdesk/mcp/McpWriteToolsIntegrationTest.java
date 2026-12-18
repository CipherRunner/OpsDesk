package com.mark.opsdesk.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.mark.opsdesk.user.Role;
import io.modelcontextprotocol.client.McpClient;
import io.modelcontextprotocol.client.McpSyncClient;
import io.modelcontextprotocol.client.transport.HttpClientStreamableHttpTransport;
import io.modelcontextprotocol.spec.McpSchema.CallToolRequest;
import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import io.modelcontextprotocol.spec.McpSchema.TextContent;
import io.modelcontextprotocol.spec.McpSchema.Tool;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Runs on a real port as well, so one test can use the official MCP client end to end. */
@SpringBootTest(
		webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
		properties = "opsdesk.mcp.write-enabled=true"
)
@ExtendWith(OutputCaptureExtension.class)
class McpWriteToolsIntegrationTest extends McpIntegrationTestBase {

	@LocalServerPort
	private int port;

	private long ticketId;

	@BeforeEach
	void setUp() throws Exception {
		createTestUser("owner", Role.REQUESTER);
		createTestUser("other", Role.REQUESTER);
		createTestUser("agent", Role.AGENT);
		ticketId = createTicketOverRest(login("owner"), "Printer is offline");
	}

	@Test
	void writeToolsAreRegisteredWhenEnabled() throws Exception {
		assertThat(listToolNames(openSession("agent"))).containsExactlyInAnyOrder(
				"search_tickets", "get_ticket", "list_assignable_users",
				"create_ticket", "add_comment", "update_ticket");
	}

	@Test
	void requesterCreatesTicketAndComments() throws Exception {
		McpSession session = openSession("owner");

		JsonNode ticket = callToolOk(session, "create_ticket",
				Map.of("title", "VPN drops", "description", "Every hour.", "priority", "HIGH"));
		assertThat(ticket.path("createdBy").asText()).isEqualTo("owner");
		assertThat(ticket.path("status").asText()).isEqualTo("OPEN");

		JsonNode comment = callToolOk(session, "add_comment",
				Map.of("ticketId", ticket.path("id").asLong(), "content", "Started today."));
		assertThat(comment.path("authorUsername").asText()).isEqualTo("owner");
	}

	@Test
	void updateTicketChangesAllFieldsAndAuditsEachOne() throws Exception {
		McpSession session = openSession("agent");

		JsonNode ticket = callToolOk(session, "update_ticket", Map.of(
				"ticketId", ticketId, "status", "IN_PROGRESS", "priority", "URGENT", "assignedTo", "agent"));
		assertThat(ticket.path("status").asText()).isEqualTo("IN_PROGRESS");
		assertThat(ticket.path("priority").asText()).isEqualTo("URGENT");
		assertThat(ticket.path("assignedTo").asText()).isEqualTo("agent");

		JsonNode details = callToolOk(session, "get_ticket", Map.of("ticketId", ticketId));
		assertThat(details.path("auditEntries").findValuesAsText("action")).containsExactly(
				"TICKET_CREATED", "STATUS_CHANGED", "PRIORITY_CHANGED", "ASSIGNEE_CHANGED");
	}

	@Test
	void updateTicketLeavesOmittedFieldsAlone() throws Exception {
		JsonNode ticket = callToolOk(openSession("agent"), "update_ticket",
				Map.of("ticketId", ticketId, "priority", "MEDIUM"));

		assertThat(ticket.path("priority").asText()).isEqualTo("MEDIUM");
		assertThat(ticket.path("status").asText()).isEqualTo("OPEN");
		assertThat(ticket.path("assignedTo").isNull()).isTrue();
	}

	@Test
	void invalidStatusTransitionIsAToolError() throws Exception {
		McpSession session = openSession("agent");
		callToolOk(session, "update_ticket", Map.of("ticketId", ticketId, "status", "CLOSED"));

		assertThat(callToolError(session, "update_ticket", Map.of("ticketId", ticketId, "status", "RESOLVED")))
				.isEqualTo("Cannot change ticket status from CLOSED to RESOLVED");
	}

	@Test
	void rejectedFieldRollsBackTheWholeUpdate() throws Exception {
		McpSession session = openSession("agent");

		assertThat(callToolError(session, "update_ticket", Map.of(
				"ticketId", ticketId, "status", "IN_PROGRESS", "priority", "URGENT", "assignedTo", "ghost")))
				.isEqualTo("Assignee 'ghost' does not exist");

		JsonNode details = callToolOk(session, "get_ticket", Map.of("ticketId", ticketId));
		assertThat(details.path("ticket").path("status").asText()).isEqualTo("OPEN");
		assertThat(details.path("ticket").path("priority").asText()).isEqualTo("LOW");
		assertThat(details.path("auditEntries").findValuesAsText("action")).containsExactly("TICKET_CREATED");
	}

	@Test
	void accessAndValidationFailuresAreToolErrors() throws Exception {
		McpSession owner = openSession("owner");
		McpSession agent = openSession("agent");

		assertThat(callToolError(owner, "update_ticket", Map.of("ticketId", ticketId, "status", "CLOSED")))
				.isEqualTo("Access denied");
		assertThat(callToolError(agent, "create_ticket",
				Map.of("title", "T", "description", "D", "priority", "LOW"))).isEqualTo("Access denied");
		assertThat(callToolError(openSession("other"), "add_comment",
				Map.of("ticketId", ticketId, "content", "Hello"))).isEqualTo("Ticket not found");
		assertThat(callToolError(agent, "update_ticket", Map.of("ticketId", ticketId)))
				.isEqualTo("At least one of status, priority or assignedTo is required");
		assertThat(callToolError(owner, "add_comment", Map.of("ticketId", ticketId, "content", " ")))
				.startsWith("Validation failed: content");
		assertThat(callToolError(owner, "create_ticket", Map.of("title", "No priority", "description", "D")))
				.startsWith("Validation failed: priority");
	}

	@Test
	void officialClientWorksOverRealHttp(CapturedOutput output) throws Exception {
		String authorization = bearer(login("agent"));
		HttpClientStreamableHttpTransport transport = HttpClientStreamableHttpTransport
				.builder("http://localhost:" + port)
				.endpoint("/mcp")
				.customizeRequest(request -> request.header(HttpHeaders.AUTHORIZATION, authorization))
				.build();

		try (McpSyncClient client = McpClient.sync(transport).build()) {
			client.initialize();
			assertThat(client.listTools().tools()).extracting(Tool::name).contains("update_ticket");

			CallToolResult updated = client.callTool(
					new CallToolRequest("update_ticket", Map.of("ticketId", ticketId, "status", "RESOLVED")));
			assertThat(updated.isError()).isFalse();

			CallToolResult rejected = client.callTool(
					new CallToolRequest("update_ticket", Map.of("ticketId", ticketId, "status", "OPEN")));
			assertThat(rejected.isError()).isTrue();
			assertThat(((TextContent) rejected.content().get(0)).text())
					.isEqualTo("Cannot change ticket status from RESOLVED to OPEN");
		}

		assertThat(output).doesNotContain("AuthorizationDeniedException");
	}
}
