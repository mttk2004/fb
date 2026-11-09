package com.facebookmini.search.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.util.Pageables;
import com.facebookmini.search.client.FriendshipClient;
import com.facebookmini.search.document.PostDocument;
import com.facebookmini.search.dto.PostSearchResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.SearchHit;
import org.springframework.data.elasticsearch.core.SearchHits;
import org.springframework.data.elasticsearch.core.query.Criteria;
import org.springframework.data.elasticsearch.core.query.CriteriaQuery;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class PostSearchService {

    private final ElasticsearchOperations elasticsearchOperations;
    private final FriendshipClient friendshipClient;

    public PagedResponse<PostSearchResponse> searchPublicPosts(String keyword, String currentUserId, int page, int size) {
        String cleanKeyword = (keyword != null) ? keyword.trim() : "";
        Pageable pageable = Pageables.of(page, size);
        if (cleanKeyword.isEmpty()) {
            return PagedResponse.from(Page.empty(pageable));
        }

        Set<String> blockedUserIds = friendshipClient.getBlockedUserIds(currentUserId);

        Criteria criteria = new Criteria("content").contains(cleanKeyword)
                .and(new Criteria("visibility").is("PUBLIC"));

        if (!blockedUserIds.isEmpty()) {
            criteria = criteria.and(new Criteria("userId").notIn(blockedUserIds));
        }

        CriteriaQuery query = new CriteriaQuery(criteria).setPageable(pageable);
        SearchHits<PostDocument> searchHits = elasticsearchOperations.search(query, PostDocument.class);

        List<PostSearchResponse> content = searchHits.getSearchHits().stream()
                .map(SearchHit::getContent)
                .map(PostSearchResponse::from)
                .toList();

        Page<PostSearchResponse> pageResult = new PageImpl<>(content, pageable, searchHits.getTotalHits());
        return PagedResponse.from(pageResult);
    }
}
