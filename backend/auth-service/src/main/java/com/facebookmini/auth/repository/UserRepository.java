package com.facebookmini.auth.repository;


import com.facebookmini.auth.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, String> {
    Optional<User> findByUsername(String username);

    Optional<User> findByEmail(String email);

    Optional<User> findByAuthProviderAndProviderId(String authProvider, String providerId);

    @Query("SELECT u FROM User u WHERE LOWER(u.username) = LOWER(:loginId) OR LOWER(u.email) = LOWER(:loginId)")
    Optional<User> findByUsernameOrEmail(@Param("loginId") String loginId);

    boolean existsByUsername(String username);

    boolean existsByEmail(String email);

    @Modifying
    @Query("DELETE FROM User u WHERE u.isActive = false AND u.createdAt < :threshold")
    int deleteUnverifiedAccountsCreatedBefore(@Param("threshold") Instant threshold);
}
