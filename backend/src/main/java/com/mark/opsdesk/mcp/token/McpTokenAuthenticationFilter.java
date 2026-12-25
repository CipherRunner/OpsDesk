package com.mark.opsdesk.mcp.token;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Accepts MCP tokens on /mcp and nowhere else: on any other path the request stays anonymous and
 * ends with 401. Ordinary JWTs are left to {@code JwtAuthenticationFilter}.
 */
@Component
public class McpTokenAuthenticationFilter extends OncePerRequestFilter {

	private static final String BEARER_MCP_TOKEN = "Bearer " + McpTokenService.TOKEN_PREFIX;

	private final RequestMatcher mcpEndpoint = PathPatternRequestMatcher.withDefaults().matcher("/mcp");
	private final McpTokenAuthenticator authenticator;

	/** Restores the context on the ASYNC dispatch that ends a streamed response. */
	private final SecurityContextRepository securityContextRepository =
			new RequestAttributeSecurityContextRepository();

	McpTokenAuthenticationFilter(McpTokenAuthenticator authenticator) {
		this.authenticator = authenticator;
	}

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		return !mcpEndpoint.matches(request);
	}

	@Override
	protected void doFilterInternal(
			HttpServletRequest request,
			HttpServletResponse response,
			FilterChain filterChain
	) throws ServletException, IOException {
		String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
		if (authorization != null && authorization.startsWith(BEARER_MCP_TOKEN)) {
			authenticator.authenticate(authorization.substring("Bearer ".length())).ifPresent(authentication -> {
				SecurityContext context = SecurityContextHolder.createEmptyContext();
				context.setAuthentication(authentication);
				SecurityContextHolder.setContext(context);
				securityContextRepository.saveContext(context, request, response);
			});
		}

		filterChain.doFilter(request, response);
	}
}
