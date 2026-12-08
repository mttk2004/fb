package com.orbi.post.repository;

import com.orbi.post.entity.AuthorProfileCache;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface AuthorProfileCacheRepository extends JpaRepository<AuthorProfileCache, String> {
    List<AuthorProfileCache> findByUserIdIn(Collection<String> userIds);
}
