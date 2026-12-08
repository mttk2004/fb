package com.orbi.friendship.repository;


import com.orbi.friendship.entity.UserProfileCache;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface UserProfileCacheRepository extends JpaRepository<UserProfileCache, String> {
}
