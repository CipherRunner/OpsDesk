package com.mark.opsdesk.mcp.token;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

interface McpTokenRepository extends JpaRepository<McpToken, Long> {

	/** Loads the owner in the same query: every MCP request needs the current role. */
	@Query("select t from McpToken t join fetch t.owner where t.tokenHash = :tokenHash")
	Optional<McpToken> findByTokenHashWithOwner(String tokenHash);

	List<McpToken> findByOwnerUsernameOrderByCreatedAtDescIdDesc(String username);

	Optional<McpToken> findByIdAndOwnerUsername(Long id, String username);

	/** The condition is repeated in SQL so that parallel requests result in a single write. */
	@Modifying
	@Query("""
			update McpToken t set t.lastUsedAt = :now
			where t.id = :id and (t.lastUsedAt is null or t.lastUsedAt <= :threshold)
			""")
	int updateLastUsedAt(Long id, Instant now, Instant threshold);
}
