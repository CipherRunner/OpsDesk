package com.mark.opsdesk.mcp.token;

import com.mark.opsdesk.security.AuthenticatedUser;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.List;

/** The token's owner with the role they have right now, limited by the token's scope. */
public class McpTokenAuthentication extends AbstractAuthenticationToken {

	private final AuthenticatedUser owner;
	private final McpTokenScope scope;

	McpTokenAuthentication(AuthenticatedUser owner, McpTokenScope scope) {
		super(List.of(new SimpleGrantedAuthority("ROLE_" + owner.role().name())));
		this.owner = owner;
		this.scope = scope;
		setAuthenticated(true);
	}

	public boolean canWrite() {
		return scope == McpTokenScope.WRITE;
	}

	@Override
	public AuthenticatedUser getPrincipal() {
		return owner;
	}

	/** The raw token is not kept after it has been checked. */
	@Override
	public Object getCredentials() {
		return null;
	}
}
