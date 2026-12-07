package com.facebookmini.search.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.util.Pageables;
import com.facebookmini.search.client.FriendshipClient;
import com.facebookmini.search.document.UserDocument;
import com.facebookmini.search.dto.UserSearchResponse;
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
public class UserSearchService {

    private final ElasticsearchOperations elasticsearchOperations;
    private final FriendshipClient friendshipClient;

    public PagedResponse<UserSearchResponse> searchUsers(String query, String currentUserId, int page, int size) {
        String cleanQuery = (query != null) ? query.trim().replaceFirst("^@+", "").trim() : "";
        Pageable pageable = Pageables.of(page, size);
        if (cleanQuery.isEmpty()) {
            return PagedResponse.from(Page.empty(pageable));
        }

        Set<String> blockedUserIds = friendshipClient.getBlockedUserIds(currentUserId);

        // Bắt đầu bằng node không phủ định có field ('userId exists') vì Criteria.and(...) trả về node gốc (head)
        // nhờ đó mọi subCriteria gắn lên criteria được Spring Data ES 5.3 biên dịch chính xác vào bool.must
        Criteria criteria = new Criteria("userId").exists()
                .and(new Criteria("isActive").is(false).not());
        if (!blockedUserIds.isEmpty()) {
            criteria = criteria.and(new Criteria("userId").notIn(blockedUserIds));
        }

        // Tách theo khoảng trắng vì Criteria.contains() ném InvalidDataAccessApiUsageException khi có dấu cách
        String[] tokens = cleanQuery.split("\\s+");
        for (String token : tokens) {
            Criteria tokenMatch = new Criteria("fullName").contains(token)
                    .or(new Criteria("username").contains(token));
            criteria.subCriteria(tokenMatch);
        }

        CriteriaQuery criteriaQuery = new CriteriaQuery(criteria).setPageable(pageable);
        SearchHits<UserDocument> searchHits = elasticsearchOperations.search(criteriaQuery, UserDocument.class);

        List<UserSearchResponse> content = searchHits.getSearchHits().stream()
                .map(SearchHit::getContent)
                .map(UserSearchResponse::from)
                .toList();

        Page<UserSearchResponse> pageResult = new PageImpl<>(content, pageable, searchHits.getTotalHits());
        return PagedResponse.from(pageResult);
    }
}
