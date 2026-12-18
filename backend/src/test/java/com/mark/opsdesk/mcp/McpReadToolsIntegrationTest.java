package com.mark.opsdesk.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.mark.opsdesk.user.Role;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Default configuration: opsdesk.mcp.write-enabled is not set. */
class McpReadToolsIntegrationTest extends McpIntegrationTestBase {

	private long ownTicketId;
	private long foreignTicketId;

	@BeforeEach
	void setUp() throws Exception {
		createTestUser("owner", Role.REQUESTER);
		createTestUser("other", Role.REQUESTER);
		createTestUser("agent", Role.AGENT);
		ownTicketId = createTicketOverRest(login("owner"), "Own ticket");
		foreignTicketId = createTicketOverRest(login("other"), "Foreign ticket");
	}

	@Test
	void endpointRequiresToken() throws Exception {
		mockMvc.perform(mcpPost(initializeRequest())).andExpect(status().isUnauthorized());
		mockMvc.perform(mcpPost(initializeRequest()).header(HttpHeaders.AUTHORIZATION, bearer("not-a-jwt")))
				.andExpect(status().isUnauthorized());
		mockMvc.perform(get("/mcp").accept(MediaType.TEXT_EVENT_STREAM)).andExpect(status().isUnauthorized());
		mockMvc.perform(delete("/mcp")).andExpect(status().isUnauthorized());
	}

	@Test
	void knownSessionIdDoesNotReplaceToken() throws Exception {
		McpSession session = openSession("owner");

		mockMvc.perform(mcpPost(initializeRequest()).header("Mcp-Session-Id", session.id()))
				.andExpect(status().isUnauthorized());
	}

	@Test
	void onlyReadToolsAreRegisteredByDefault() throws Exception {
		McpSession session = openSession("agent");

		assertThat(listToolNames(session))
				.containsExactlyInAnyOrder("search_tickets", "get_ticket", "list_assignable_users");

		JsonNode response = callTool(session, "update_ticket", Map.of("ticketId", ownTicketId, "status", "CLOSED"));
		assertThat(response.has("error")).as(response.toString()).isTrue();
	}

	@Test
	void schemaListsEnumValuesAndRequiredParameters() throws Exception {
		JsonNode tools = send(openSession("owner"), "tools/list", Map.of()).path("result").path("tools");

		for (JsonNode tool : tools) {
			JsonNode schema = tool.path("inputSchema");
			if (tool.path("name").asText().equals("search_tickets")) {
				assertThat(schema.path("properties").path("status").path("enum"))
						.extracting(JsonNode::asText)
						.containsExactly("OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED");
				assertThat(schema.path("required")).isEmpty();
			}
			if (tool.path("name").asText().equals("get_ticket")) {
				assertThat(schema.path("required")).extracting(JsonNode::asText).containsExactly("ticketId");
			}
		}
	}

	@Test
	void requesterSearchReturnsOnlyOwnTickets() throws Exception {
		JsonNode page = callToolOk(openSession("owner"), "search_tickets", Map.of());

		assertThat(page.path("totalElements").asLong()).isEqualTo(1);
		assertThat(page.path("content")).singleElement()
				.satisfies(ticket -> assertThat(ticket.path("id").asLong()).isEqualTo(ownTicketId));
	}

	@Test
	void agentSearchFiltersAndPaginates() throws Exception {
		McpSession session = openSession("agent");

		JsonNode secondPage = callToolOk(session, "search_tickets",
				Map.of("status", "OPEN", "priority", "LOW", "page", 1, "size", 1));
		assertThat(secondPage.path("totalElements").asLong()).isEqualTo(2);
		assertThat(secondPage.path("content")).singleElement()
				.satisfies(ticket -> assertThat(ticket.path("id").asLong()).isEqualTo(ownTicketId));

		assertThat(callToolOk(session, "search_tickets", Map.of("status", "CLOSED")).path("content")).isEmpty();
	}

	@Test
	void getTicketReturnsCommentsAndAuditInOneCall() throws Exception {
		McpSession session = openSession("owner");
		mockMvc.perform(post("/api/tickets/{id}/comments", ownTicketId)
						.header(HttpHeaders.AUTHORIZATION, bearer(session.token()))
						.contentType(MediaType.APPLICATION_JSON)
						.content(json(Map.of("content", "Any update?"))))
				.andExpect(status().isCreated());

		JsonNode details = callToolOk(session, "get_ticket", Map.of("ticketId", ownTicketId));

		assertThat(details.path("ticket").path("title").asText()).isEqualTo("Own ticket");
		assertThat(details.path("ticket").path("createdAt").asText()).matches("\\d{4}-\\d{2}-\\d{2}T.*Z");
		assertThat(details.path("ticket").path("allowedStatusTransitions")).hasSize(3);
		assertThat(details.path("comments").findValuesAsText("content")).containsExactly("Any update?");
		assertThat(details.path("auditEntries").findValuesAsText("action"))
				.containsExactly("TICKET_CREATED", "COMMENT_ADDED");
	}

	@Test
	void foreignAndMissingTicketsLookTheSameToRequester() throws Exception {
		McpSession session = openSession("owner");

		assertThat(callToolError(session, "get_ticket", Map.of("ticketId", foreignTicketId)))
				.isEqualTo("Ticket not found");
		assertThat(callToolError(session, "get_ticket", Map.of("ticketId", 999_999_999L)))
				.isEqualTo("Ticket not found");
	}

	@Test
	void assignableUsersAreHiddenFromRequesters() throws Exception {
		assertThat(callToolOk(openSession("agent"), "list_assignable_users", Map.of()).findValuesAsText("username"))
				.containsExactly("agent");
		assertThat(callToolError(openSession("owner"), "list_assignable_users", Map.of()))
				.isEqualTo("Access denied");
	}

	@Test
	void invalidArgumentsAreReportedAsToolErrors() throws Exception {
		McpSession session = openSession("owner");

		assertThat(callToolError(session, "search_tickets", Map.of("size", 101))).startsWith("Validation failed: size");
		assertThat(callToolError(session, "search_tickets", Map.of("page", -1))).startsWith("Validation failed: page");
		assertThat(callToolError(session, "search_tickets", Map.of("status", "DONE"))).contains("DONE");
		assertThat(callToolError(session, "get_ticket", Map.of())).isEqualTo("Validation failed: ticketId is required");
	}

	/** The SSE response ends with an ASYNC dispatch that runs through Spring Security again. */
	@Test
	void asyncDispatchAfterToolCallStaysAuthenticated() throws Exception {
		MvcResult result = perform(openSession("owner"), "tools/call",
				Map.of("name", "search_tickets", "arguments", Map.of()));

		mockMvc.perform(asyncDispatch(result)).andExpect(status().isOk());
	}
}
