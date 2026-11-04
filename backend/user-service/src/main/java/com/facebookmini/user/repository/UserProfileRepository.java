package com.facebookmini.user.repository;


import com.facebookmini.user.entity.UserProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface UserProfileRepository extends JpaRepository<UserProfile, String> {
    Optional<UserProfile> findByUserId(String userId);

    Optional<UserProfile> findByUsername(String username);

    boolean existsByUsername(String username);

    List<UserProfile> findByUserIdIn(Collection<String> userIds);

    List<UserProfile> findByIsActiveFalse();
}
