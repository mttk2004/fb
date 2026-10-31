package com.facebookmini.search.repository;


import com.facebookmini.search.document.PostDocument;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.elasticsearch.repository.ElasticsearchRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PostSearchRepository extends ElasticsearchRepository<PostDocument, String> {
    Page<PostDocument> findByContentContainingAndVisibility(
            String keyword, String visibility, Pageable pageable);
}
