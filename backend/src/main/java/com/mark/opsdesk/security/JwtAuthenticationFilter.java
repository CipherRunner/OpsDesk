package com.mark.opsdesk.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

	private final JwtService jwtService;

	/**
	 * Keeps the context for the lifetime of the request. This filter does not run again on the ASYNC
	 * dispatch that ends a streamed response (/mcp); Spring Security restores the context from here.
	 */
	private final SecurityContextRepository securityContextRepository =
			new RequestAttributeSecurityContextRepository();

	public JwtAuthenticationFilter(JwtService jwtService) {
		this.jwtService = jwtService;
	}

	@Override
	protected void doFilterInternal(
			HttpServletRequest request,
			HttpServletResponse response,
			FilterChain filterChain
	) throws ServletException, IOException {
		String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
		if (authorization != null
				&& authorization.startsWith("Bearer ")
				&& SecurityContextHolder.getContext().getAuthentication() == null) {
			String token = authorization.substring("Bearer ".length());
			jwtService.parseToken(token).ifPresent(authenticatedUser -> {
				UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
						authenticatedUser,
						null,
						List.of(new SimpleGrantedAuthority("ROLE_" + authenticatedUser.role().name()))
				);
				SecurityContextHolder.getContext().setAuthentication(authentication);
				securityContextRepository.saveContext(SecurityContextHolder.getContext(), request, response);
			});
		}

		filterChain.doFilter(request, response);
	}
}
