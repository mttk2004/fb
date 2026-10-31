package com.facebookmini.search.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.util.Pageables;
import com.facebookmini.search.client.FriendshipClient;
import com.facebookmini.search.document.UserDocument;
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

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class UserSearchService {

    private final ElasticsearchOperations elasticsearchOperations;
    private final FriendshipClient friendshipClient;

    public PagedResponse<UserDocument> searchUsers(String query, String currentUserId, int page, int size) {
        String cleanQuery = (query != null) ? query.trim() : "";
        Pageable pageable = Pageables.of(page, size);
        if (cleanQuery.isEmpty()) {
            return PagedResponse.from(Page.empty(pageable));
        }

        Set<String> blockedUserIds = friendshipClient.getBlockedUserIds(currentUserId);

        Criteria matchCriteria = new Criteria("fullName").contains(cleanQuery)
                .or(new Criteria("username").contains(cleanQuery));

        Criteria criteria = new Criteria().subCriteria(matchCriteria);

        if (!blockedUserIds.isEmpty()) {
            criteria = criteria.and(new Criteria("userId").notIn(blockedUserIds));
        }

        CriteriaQuery criteriaQuery = new CriteriaQuery(criteria).setPageable(pageable);
        SearchHits<UserDocument> searchHits = elasticsearchOperations.search(criteriaQuery, UserDocument.class);

        Set<String> seenIdentifiers = new HashSet<>();
        List<UserDocument> content = searchHits.getSearchHits().stream()
                .map(SearchHit::getContent)
                .filter(u -> {
                    String key = (u.getUsername() != null && !u.getUsername().isBlank())
                            ? u.getUsername().trim().toLowerCase(Locale.ROOT)
                            : u.getUserId();
                    return key == null || seenIdentifiers.add(key);
                })
                .toList();

        Page<UserDocument> pageResult = new PageImpl<>(content, pageable, searchHits.getTotalHits());
        return PagedResponse.from(pageResult);
    }
}
