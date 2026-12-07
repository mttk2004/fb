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

import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class PostSearchService {

    private final ElasticsearchOperations elasticsearchOperations;
    private final FriendshipClient friendshipClient;

    public PagedResponse<PostSearchResponse> searchPublicPosts(String keyword, String currentUserId, int page, int size) {
        String cleanKeyword = (keyword != null) ? keyword.trim() : "";
        Pageable pageable = Pageables.of(page, size);
        boolean isHashtagQuery = cleanKeyword.startsWith("#");
        // Elasticsearch standard analyzer tự loại ký tự '#' khi đánh chỉ mục, nên cần bỏ '#' đầu để khớp token
        String searchTerm = isHashtagQuery ? cleanKeyword.replaceFirst("^#+", "").trim() : cleanKeyword;
        if (searchTerm.isEmpty()) {
            return PagedResponse.from(Page.empty(pageable));
        }

        Set<String> blockedUserIds = friendshipClient.getBlockedUserIds(currentUserId);

        // Spring Data Elasticsearch Criteria.contains() ném InvalidDataAccessApiUsageException nếu chứa khoảng trắng
        String[] tokens = searchTerm.split("\\s+");
        Criteria criteria = new Criteria("content").contains(tokens[0]);
        for (int i = 1; i < tokens.length; i++) {
            criteria = criteria.and(new Criteria("content").contains(tokens[i]));
        }
        criteria = criteria.and(new Criteria("visibility").is("PUBLIC"));

        if (!blockedUserIds.isEmpty()) {
            criteria = criteria.and(new Criteria("userId").notIn(blockedUserIds));
        }

        CriteriaQuery query = new CriteriaQuery(criteria).setPageable(pageable);
        SearchHits<PostDocument> searchHits = elasticsearchOperations.search(query, PostDocument.class);

        List<PostSearchResponse> content = searchHits.getSearchHits().stream()
                .map(SearchHit::getContent)
                .map(PostSearchResponse::from)
                .toList();

        if (isHashtagQuery && content.size() > 1) {
            Pattern exactHashtagPattern = Pattern.compile(
                    "(?<![\\p{L}\\p{N}_])#" + Pattern.quote(searchTerm) + "(?![\\p{L}\\p{N}_])",
                    Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
            );
            content = content.stream()
                    .sorted(Comparator.comparing((PostSearchResponse post) ->
                            post.content() == null || !exactHashtagPattern.matcher(post.content()).find()))
                    .toList();
        }

        Page<PostSearchResponse> pageResult = new PageImpl<>(content, pageable, searchHits.getTotalHits());
        return PagedResponse.from(pageResult);
    }
}
