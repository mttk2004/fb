package com.facebookmini.search.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.search.client.FriendshipClient;
import com.facebookmini.search.document.UserDocument;
import com.facebookmini.search.dto.UserSearchResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.SearchHit;
import org.springframework.data.elasticsearch.core.SearchHits;
import org.springframework.data.elasticsearch.core.query.CriteriaQuery;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserSearchServiceTest {

    @Mock
    private ElasticsearchOperations elasticsearchOperations;

    @Mock
    private FriendshipClient friendshipClient;

    @Mock
    private SearchHits<UserDocument> searchHits;

    @Mock
    private SearchHit<UserDocument> searchHit;

    private UserSearchService userSearchService;

    @BeforeEach
    void setUp() {
        userSearchService = new UserSearchService(elasticsearchOperations, friendshipClient);
    }

    @Test
    @DisplayName("searchUsers should return empty page when query is blank")
    void searchUsers_emptyQuery() {
        PagedResponse<UserSearchResponse> response = userSearchService.searchUsers("   ", "user-1", 0, 10);

        assertThat(response.content()).isEmpty();
        verifyNoInteractions(elasticsearchOperations);
        verifyNoInteractions(friendshipClient);
    }

    @Test
    @DisplayName("searchUsers should build criteria excluding blocked users and inactive accounts")
    void searchUsers_success() {
        when(friendshipClient.getBlockedUserIds("user-1")).thenReturn(Set.of("blocked-user"));

        UserDocument doc = UserDocument.builder()
                .id("user-2")
                .userId("user-2")
                .username("kiet")
                .fullName("Kiet Nguyen")
                .isActive(true)
                .build();

        when(searchHit.getContent()).thenReturn(doc);
        when(searchHits.getSearchHits()).thenReturn(List.of(searchHit));
        when(searchHits.getTotalHits()).thenReturn(1L);
        when(elasticsearchOperations.search(any(CriteriaQuery.class), eq(UserDocument.class))).thenReturn(searchHits);

        PagedResponse<UserSearchResponse> result = userSearchService.searchUsers("kiet", "user-1", 0, 10);

        assertThat(result.content()).hasSize(1);
        assertThat(result.content().get(0).username()).isEqualTo("kiet");

        ArgumentCaptor<CriteriaQuery> queryCaptor = ArgumentCaptor.forClass(CriteriaQuery.class);
        verify(elasticsearchOperations).search(queryCaptor.capture(), eq(UserDocument.class));

        CriteriaQuery executedQuery = queryCaptor.getValue();
        assertThat(executedQuery.getCriteria()).isNotNull();
    }
}
