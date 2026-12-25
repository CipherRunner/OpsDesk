package com.mark.opsdesk.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.mark.opsdesk.IntegrationTestBase;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Speaks just enough Streamable HTTP over MockMvc to open a session and call tools.
 */
abstract class McpIntegrationTestBase extends IntegrationTestBase {

	private static final String SESSION_HEADER = "Mcp-Session-Id";

	/** An MCP session opened with one user's token. */
	protected record McpSession(String token, String id) {
	}

	protected McpSession openSession(String username) throws Exception {
		return openSessionWithToken(login(username));
	}

	protected McpSession openSessionWithToken(String token) throws Exception {
		MvcResult result = mockMvc.perform(mcpPost(initializeRequest())
						.header(HttpHeaders.AUTHORIZATION, bearer(token)))
				.andExpect(status().isOk())
				.andReturn();
		McpSession session = new McpSession(token, result.getResponse().getHeader(SESSION_HEADER));
		assertThat(session.id()).isNotBlank();

		mockMvc.perform(mcpPost(session, Map.of("jsonrpc", "2.0", "method", "notifications/initialized")))
				.andExpect(status().isAccepted());
		return session;
	}

	protected List<String> listToolNames(McpSession session) throws Exception {
		return send(session, "tools/list", Map.of()).path("result").path("tools").findValuesAsText("name");
	}

	protected JsonNode callTool(McpSession session, String name, Map<String, Object> arguments) throws Exception {
		return send(session, "tools/call", Map.of("name", name, "arguments", arguments));
	}

	/** Calls a tool that must succeed and returns its JSON payload. */
	protected JsonNode callToolOk(McpSession session, String name, Map<String, Object> arguments) throws Exception {
		JsonNode result = callTool(session, name, arguments).path("result");
		assertThat(result.path("isError").asBoolean()).as(result.toString()).isFalse();
		return objectMapper.readTree(textOf(result));
	}

	/** Calls a tool that must fail and returns the error text shown to the client. */
	protected String callToolError(McpSession session, String name, Map<String, Object> arguments) throws Exception {
		JsonNode result = callTool(session, name, arguments).path("result");
		assertThat(result.path("isError").asBoolean()).as(result.toString()).isTrue();
		return textOf(result);
	}

	protected JsonNode send(McpSession session, String method, Map<String, Object> params) throws Exception {
		return readEvent(perform(session, method, params));
	}

	protected String createMcpToken(String username, String scope) throws Exception {
		MvcResult result = mockMvc.perform(post("/api/mcp-tokens")
						.header(HttpHeaders.AUTHORIZATION, bearer(login(username)))
						.contentType(MediaType.APPLICATION_JSON)
						.content(json(Map.of("name", "test", "scope", scope))))
				.andExpect(status().isCreated())
				.andReturn();
		return objectMapper.readTree(result.getResponse().getContentAsString()).path("token").asText();
	}

	/** Any request in the session must be rejected before it reaches the MCP server. */
	protected void assertUnauthorized(McpSession session) throws Exception {
		mockMvc.perform(mcpPost(session, request("tools/list", Map.of()))).andExpect(status().isUnauthorized());
	}

	protected MvcResult perform(McpSession session, String method, Map<String, Object> params) throws Exception {
		return mockMvc.perform(mcpPost(session, request(method, params)))
				.andExpect(status().isOk())
				.andReturn();
	}

	protected Map<String, Object> initializeRequest() {
		return request("initialize", Map.of(
				"protocolVersion", "2025-06-18",
				"capabilities", Map.of(),
				"clientInfo", Map.of("name", "opsdesk-test", "version", "1.0.0")
		));
	}

	protected MockHttpServletRequestBuilder mcpPost(Object body) throws Exception {
		return post("/mcp")
				.contentType(MediaType.APPLICATION_JSON)
				.accept(MediaType.APPLICATION_JSON, MediaType.TEXT_EVENT_STREAM)
				.content(json(body));
	}

	private MockHttpServletRequestBuilder mcpPost(McpSession session, Object body) throws Exception {
		return mcpPost(body)
				.header(HttpHeaders.AUTHORIZATION, bearer(session.token()))
				.header(SESSION_HEADER, session.id());
	}

	protected long createTicketOverRest(String token, String title) throws Exception {
		MvcResult result = mockMvc.perform(post("/api/tickets")
						.header(HttpHeaders.AUTHORIZATION, bearer(token))
						.contentType(MediaType.APPLICATION_JSON)
						.content(json(Map.of("title", title, "description", "Details", "priority", "LOW"))))
				.andExpect(status().isCreated())
				.andReturn();
		return objectMapper.readTree(result.getResponse().getContentAsString()).path("id").asLong();
	}

	private static Map<String, Object> request(String method, Map<String, Object> params) {
		return Map.of("jsonrpc", "2.0", "id", 1, "method", method, "params", params);
	}

	private static String textOf(JsonNode result) {
		return result.path("content").path(0).path("text").asText();
	}

	/** Responses to requests arrive as a server-sent event whose data line holds the JSON-RPC message. */
	private JsonNode readEvent(MvcResult result) throws Exception {
		String body = result.getResponse().getContentAsString(StandardCharsets.UTF_8);
		String data = body.lines()
				.filter(line -> line.startsWith("data:"))
				.findFirst()
				.orElseThrow(() -> new AssertionError("No SSE data in response: " + body));
		return objectMapper.readTree(data.substring("data:".length()));
	}
}
