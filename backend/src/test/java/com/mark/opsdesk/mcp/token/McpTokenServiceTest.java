package com.mark.opsdesk.mcp.token;

import com.mark.opsdesk.mcp.token.dto.CreatedMcpTokenResponse;
import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

class McpTokenServiceTest {

	@Test
	void acceptsWholeDaysUpToTheMaximum() {
		assertThatCode(() -> service("P90D", "P90D")).doesNotThrowAnyException();
	}

	@Test
	void rejectsLifetimesThatMakeNoSense() {
		assertThatIllegalStateException().isThrownBy(() -> service("P91D", "P90D"))
				.withMessageContaining("must not be longer");
		assertThatIllegalStateException().isThrownBy(() -> service("PT0S", "P90D"))
				.withMessageContaining("OPS_DESK_MCP_TOKEN_DEFAULT_TTL");
		assertThatIllegalStateException().isThrownBy(() -> service("P30D", "PT36H"))
				.withMessageContaining("OPS_DESK_MCP_TOKEN_MAX_TTL");
	}

	@Test
	void creationResponseHidesTheTokenInToString() {
		assertThat(new CreatedMcpTokenResponse("opsdesk_mcp_secret", null).toString()).doesNotContain("secret");
	}

	private static McpTokenService service(String defaultExpiration, String maxExpiration) {
		return new McpTokenService(
				null, null, null, Duration.parse(defaultExpiration), Duration.parse(maxExpiration), false);
	}
}
