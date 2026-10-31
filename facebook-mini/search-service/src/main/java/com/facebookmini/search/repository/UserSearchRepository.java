package com.facebookmini.search.repository;

import com.facebookmini.search.document.UserDocument;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.elasticsearch.repository.ElasticsearchRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UserSearchRepository extends ElasticsearchRepository<UserDocument, String> {

    Page<UserDocument> findByFullNameContainingOrUsernameContaining(
            String fullName, String username, Pageable pageable);

    Optional<UserDocument> findByUserId(String userId);
}
