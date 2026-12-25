package com.mark.opsdesk.mcp.token;

import com.mark.opsdesk.mcp.token.dto.CreateMcpTokenRequest;
import com.mark.opsdesk.mcp.token.dto.CreatedMcpTokenResponse;
import com.mark.opsdesk.mcp.token.dto.McpTokenListResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Needs an ordinary access JWT: MCP tokens are not accepted under /api. */
@RestController
@RequestMapping("/api/mcp-tokens")
public class McpTokenController {

	private final McpTokenService mcpTokenService;

	public McpTokenController(McpTokenService mcpTokenService) {
		this.mcpTokenService = mcpTokenService;
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public CreatedMcpTokenResponse createToken(@Valid @RequestBody CreateMcpTokenRequest request) {
		return mcpTokenService.createToken(request);
	}

	@GetMapping
	public McpTokenListResponse getOwnTokens() {
		return mcpTokenService.getOwnTokens();
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void revokeToken(@PathVariable Long id) {
		mcpTokenService.revokeOwnToken(id);
	}
}
