package com.facebookmini.search.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.search.client.FriendshipClient;
import com.facebookmini.search.document.PostDocument;
import com.facebookmini.search.document.UserDocument;
import com.facebookmini.search.dto.PostSearchResponse;
import com.facebookmini.search.dto.UserSearchResponse;
import com.facebookmini.search.kafka.UserProfileSearchConsumer;
import com.facebookmini.search.repository.UserSearchRepository;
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
import org.springframework.data.elasticsearch.core.query.Criteria;
import org.springframework.data.elasticsearch.core.query.CriteriaQuery;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostSearchServiceTest {

    @Mock
    private ElasticsearchOperations elasticsearchOperations;
    @Mock
    private FriendshipClient friendshipClient;
    @Mock
    private UserSearchRepository userSearchRepository;

    private PostSearchService postSearchService;
    private UserSearchService userSearchService;
    private UserProfileSearchConsumer profileSearchConsumer;

    @BeforeEach
    void setUp() {
        postSearchService = new PostSearchService(elasticsearchOperations, friendshipClient);
        userSearchService = new UserSearchService(elasticsearchOperations, friendshipClient);
        profileSearchConsumer = new UserProfileSearchConsumer(elasticsearchOperations, userSearchRepository);
    }

    @SuppressWarnings("unchecked")
    private SearchHit<PostDocument> hitOf(PostDocument doc) {
        SearchHit<PostDocument> hit = mock(SearchHit.class);
        when(hit.getContent()).thenReturn(doc);
        return hit;
    }

    @Test
    @DisplayName("searchPublicPosts returns empty page for null, blank, or '#'-only keywords without querying ES")
    void searchPublicPosts_emptyOrOnlyHashes() {
        assertThat(postSearchService.searchPublicPosts(null, "u-1", 0, 10).content()).isEmpty();
        assertThat(postSearchService.searchPublicPosts("   ", "u-1", 0, 10).content()).isEmpty();
        assertThat(postSearchService.searchPublicPosts("###", "u-1", 0, 10).content()).isEmpty();
        verifyNoInteractions(elasticsearchOperations, friendshipClient);
    }

    @Test
    @DisplayName("P2: searchPublicPosts strips leading '#' for ES standard analyzer and prioritizes exact #hashtag matches")
    @SuppressWarnings("unchecked")
    void searchPublicPosts_stripsLeadingHashAndPrioritizesExactHashtag() {
        when(friendshipClient.getBlockedUserIds("u-1")).thenReturn(Set.of());

        PostDocument plainMention = PostDocument.builder()
                .id("p-plain").userId("u-2").content("Learning Microservices architecture today")
                .visibility("PUBLIC").createdAt(Instant.now()).build();
        PostDocument exactTag = PostDocument.builder()
                .id("p-tag").userId("u-3").content("Deployed #Microservices with Spring Boot!")
                .visibility("PUBLIC").createdAt(Instant.now()).build();

        SearchHit<PostDocument> plainHit = hitOf(plainMention);
        SearchHit<PostDocument> tagHit = hitOf(exactTag);
        SearchHits<PostDocument> hits = mock(SearchHits.class);
        when(hits.getSearchHits()).thenReturn(List.of(plainHit, tagHit));
        when(hits.getTotalHits()).thenReturn(2L);
        when(elasticsearchOperations.search(any(CriteriaQuery.class), eq(PostDocument.class))).thenReturn(hits);

        PagedResponse<PostSearchResponse> res = postSearchService.searchPublicPosts("#Microservices", "u-1", 0, 10);

        ArgumentCaptor<CriteriaQuery> captor = ArgumentCaptor.forClass(CriteriaQuery.class);
        verify(elasticsearchOperations).search(captor.capture(), eq(PostDocument.class));
        List<Criteria> chain = captor.getValue().getCriteria().getCriteriaChain();
        Object searchedValue = chain.getFirst().getQueryCriteriaEntries().iterator().next().getValue();
        assertThat(searchedValue).isEqualTo("Microservices");

        assertThat(res.content()).extracting(PostSearchResponse::id).containsExactly("p-tag", "p-plain");
        assertThat(res.totalElements()).isEqualTo(2L);
    }

    @Test
    @DisplayName("searchPublicPosts queries PUBLIC posts and adds userId notIn filter when blocked users exist")
    @SuppressWarnings("unchecked")
    void searchPublicPosts_filtersBlockedUsers() {
        when(friendshipClient.getBlockedUserIds("u-1")).thenReturn(Set.of("u-blocked"));

        PostDocument pub = PostDocument.builder()
                .id("p-1").userId("u-2").content("Spring Boot 3").visibility("PUBLIC").createdAt(Instant.now()).build();
        SearchHit<PostDocument> pubHit = hitOf(pub);
        SearchHits<PostDocument> hits = mock(SearchHits.class);
        when(hits.getSearchHits()).thenReturn(List.of(pubHit));
        when(hits.getTotalHits()).thenReturn(1L);
        when(elasticsearchOperations.search(any(CriteriaQuery.class), eq(PostDocument.class))).thenReturn(hits);

        PagedResponse<PostSearchResponse> res = postSearchService.searchPublicPosts("  Spring Boot  ", "u-1", 0, 10);
        assertThat(res.content()).hasSize(1);

        ArgumentCaptor<CriteriaQuery> captor = ArgumentCaptor.forClass(CriteriaQuery.class);
        verify(elasticsearchOperations).search(captor.capture(), eq(PostDocument.class));
        List<Criteria> chain = captor.getValue().getCriteria().getCriteriaChain();
        assertThat(chain).anyMatch(c -> c.getField() != null && "visibility".equals(c.getField().getName()));
        assertThat(chain).anyMatch(c -> c.getField() != null && "userId".equals(c.getField().getName()));
    }

    @Test
    @DisplayName("P2: UserSearchService strips leading '@' and returns empty for '@'-only query")
    @SuppressWarnings("unchecked")
    void userSearchService_stripsLeadingAt() {
        assertThat(userSearchService.searchUsers("@@@", "u-1", 0, 10).content()).isEmpty();
        verifyNoInteractions(elasticsearchOperations);

        when(friendshipClient.getBlockedUserIds(null)).thenReturn(Set.of());
        SearchHits<UserDocument> emptyHits = mock(SearchHits.class);
        when(emptyHits.getSearchHits()).thenReturn(List.of());
        when(emptyHits.getTotalHits()).thenReturn(0L);
        when(elasticsearchOperations.search(any(CriteriaQuery.class), eq(UserDocument.class))).thenReturn(emptyHits);

        PagedResponse<UserSearchResponse> res = userSearchService.searchUsers("@kiet", null, 0, 10);
        assertThat(res.content()).isEmpty();

        ArgumentCaptor<CriteriaQuery> captor = ArgumentCaptor.forClass(CriteriaQuery.class);
        verify(elasticsearchOperations).search(captor.capture(), eq(UserDocument.class));
        Criteria singleCriteria = captor.getValue().getCriteria();
        assertThat(singleCriteria.isNegating()).isFalse();
        assertThat(singleCriteria.isOr()).isFalse();
        assertThat(singleCriteria.getCriteriaChain()).allSatisfy(c -> assertThat(c.getField()).isNotNull());
        Criteria sub = singleCriteria.getSubCriteria().iterator().next();
        Object term = sub.getCriteriaChain().getFirst().getQueryCriteriaEntries().iterator().next().getValue();
        assertThat(term).isEqualTo("kiet");

        // Multi-word query with blocked users keeps non-negated tail node with 2 AND-ed token subCriteria
        when(friendshipClient.getBlockedUserIds("u-1")).thenReturn(Set.of("u-blk"));
        PagedResponse<UserSearchResponse> multiWord = userSearchService.searchUsers("Tuấn   Kiệt", "u-1", 0, 10);
        assertThat(multiWord.content()).isEmpty();
        verify(elasticsearchOperations, times(2)).search(captor.capture(), eq(UserDocument.class));
        Criteria multiCriteria = captor.getValue().getCriteria();
        assertThat(multiCriteria.isNegating()).isFalse();
        assertThat(multiCriteria.getSubCriteria()).hasSize(2);
        assertThat(multiCriteria.getCriteriaChain()).allSatisfy(c -> assertThat(c.getField()).isNotNull());
    }

    @Test
    @DisplayName("UserProfileSearchConsumer skips blank userId, skips updateByQuery when no post fields changed, creates missing doc")
    void userProfileSearchConsumer_edgeBranches() {
        profileSearchConsumer.consumeUserProfileUpdated(
                new UserProfileUpdatedEvent("   ", "u", "Name", null, null, null));
        verifyNoInteractions(elasticsearchOperations, userSearchRepository);

        // Admin lock event (no displayName/avatarUrl change) skips post updateByQuery and inserts fallback UserDocument
        when(userSearchRepository.findById("u-new")).thenReturn(Optional.empty());
        profileSearchConsumer.consumeUserProfileUpdated(
                new UserProfileUpdatedEvent("u-new", "  ", "  ", null, null, false));
        verifyNoInteractions(elasticsearchOperations);

        ArgumentCaptor<UserDocument> captor = ArgumentCaptor.forClass(UserDocument.class);
        verify(userSearchRepository).save(captor.capture());
        assertThat(captor.getValue().getUsername()).isEqualTo("u-new");
        assertThat(captor.getValue().getIsActive()).isFalse();
        assertThat(captor.getValue().getIsVerified()).isFalse();
    }
}
