package com.mark.opsdesk.user;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;

interface AuthSessionRepository extends JpaRepository<AuthSession, Long> {

	/** Holds the row lock until the transaction ends. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select s from AuthSession s where s.id = :id")
	Optional<AuthSession> findByIdForUpdate(Long id);

	@Modifying
	@Query("delete from AuthSession s where not exists (select 1 from RefreshToken t where t.session = s)")
	int deleteWithoutTokens();
}
