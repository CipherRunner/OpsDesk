package com.mark.opsdesk.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Optional;

interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {

	Optional<RefreshToken> findByTokenHash(String tokenHash);

	/** Returns only the id, so the token itself is first loaded after its session is locked. */
	@Query("select t.session.id from RefreshToken t where t.tokenHash = :tokenHash")
	Optional<Long> findSessionIdByTokenHash(String tokenHash);

	@Modifying
	@Query("delete from RefreshToken t where t.expiresAt <= :now")
	int deleteExpired(Instant now);
}
