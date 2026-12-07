package com.facebookmini.post.service;

import com.facebookmini.common.constant.AggregateTypeConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.facebookmini.post.client.FriendshipClient;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.entity.AuthorProfileCache;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostOutboxEvent;
import com.facebookmini.post.entity.PostVisibility;
import com.facebookmini.post.repository.AuthorProfileCacheRepository;
import com.facebookmini.post.repository.PostOutboxEventRepository;
import com.facebookmini.post.repository.PostRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostSupportServiceTest {

    @Mock
    private PostRepository postRepository;
    @Mock
    private AuthorProfileCacheRepository authorProfileCacheRepository;
    @Mock
    private PostOutboxEventRepository outboxEventRepository;
    @Mock
    private OutboxEventPublisherHelper outboxHelper;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private FriendshipClient friendshipClient;

    @InjectMocks
    private PostSupportService postSupportService;

    @Test
    @DisplayName("saveOutboxEvent builds, persists and publishes trigger event")
    void saveOutboxEvent_success() {
        PostOutboxEvent outboxEvent = new PostOutboxEvent();
        when(outboxHelper.buildEvent(any(), eq(AggregateTypeConstants.POST), eq("p-1"), eq(OutboxEventType.POST_SEARCH), eq("payload")))
                .thenReturn(outboxEvent);

        postSupportService.saveOutboxEvent("p-1", OutboxEventType.POST_SEARCH, "payload");

        verify(outboxEventRepository).save(outboxEvent);
        verify(eventPublisher).publishEvent(any(OutboxTriggerEvent.class));
    }

    @Test
    @DisplayName("resolveAuthorSummary returns cached summary on hit and default on miss")
    void resolveAuthorSummary_hitAndMiss() {
        AuthorProfileCache cache = new AuthorProfileCache("u-1", "kiet", "Tuấn Kiệt", "https://cdn/a.png", true, Instant.now());
        when(authorProfileCacheRepository.findById("u-1")).thenReturn(Optional.of(cache));
        when(authorProfileCacheRepository.findById("u-missing")).thenReturn(Optional.empty());

        AuthorSummary hit = postSupportService.resolveAuthorSummary("u-1");
        assertThat(hit.id()).isEqualTo("u-1");
        assertThat(hit.username()).isEqualTo("kiet");
        assertThat(hit.displayName()).isEqualTo("Tuấn Kiệt");
        assertThat(hit.isVerified()).isTrue();

        AuthorSummary miss = postSupportService.resolveAuthorSummary("u-missing");
        assertThat(miss.id()).isEqualTo("u-missing");
        assertThat(miss.isVerified()).isFalse();
    }

    @Test
    @DisplayName("resolveAuthorMap handles empty/null collections and maps cached authors")
    void resolveAuthorMap_emptyAndPopulated() {
        assertThat(postSupportService.resolveAuthorMap(null)).isEmpty();
        assertThat(postSupportService.resolveAuthorMap(Collections.emptyList())).isEmpty();

        AuthorProfileCache cache = new AuthorProfileCache("u-2", "minh", "Minh Anh", null, false, Instant.now());
        when(authorProfileCacheRepository.findByUserIdIn(List.of("u-2"))).thenReturn(List.of(cache));

        Map<String, AuthorSummary> map = postSupportService.resolveAuthorMap(List.of("u-2"));
        assertThat(map).containsKey("u-2");
        assertThat(map.get("u-2").displayName()).isEqualTo("Minh Anh");
    }

    @Test
    @DisplayName("validatePostVisibility allows owner, enforces block check, public, friends-only, and private")
    void validatePostVisibility_allBranches() {
        Post post = new Post();
        post.setUserId("author-1");
        post.setVisibility(PostVisibility.PRIVATE);

        // 1. Owner always allowed
        assertThatCode(() -> postSupportService.validatePostVisibility(post, "author-1")).doesNotThrowAnyException();

        // 2. Blocked viewer rejected even for PUBLIC post
        post.setVisibility(PostVisibility.PUBLIC);
        when(friendshipClient.isBlocked("blocked-user", "author-1")).thenReturn(true);
        assertThatThrownBy(() -> postSupportService.validatePostVisibility(post, "blocked-user"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.TARGET_USER_BLOCKED));

        // 3. PUBLIC allowed for non-blocked viewer and anonymous guest
        when(friendshipClient.isBlocked("viewer-1", "author-1")).thenReturn(false);
        assertThatCode(() -> postSupportService.validatePostVisibility(post, "viewer-1")).doesNotThrowAnyException();
        assertThatCode(() -> postSupportService.validatePostVisibility(post, null)).doesNotThrowAnyException();

        // 4. FRIENDS_ONLY rejects guest, allows friend, rejects non-friend
        post.setVisibility(PostVisibility.FRIENDS_ONLY);
        assertThatThrownBy(() -> postSupportService.validatePostVisibility(post, " "))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.POST_ACCESS_DENIED));

        when(postRepository.areFriends("viewer-1", "author-1")).thenReturn(true);
        assertThatCode(() -> postSupportService.validatePostVisibility(post, "viewer-1")).doesNotThrowAnyException();

        when(postRepository.areFriends("viewer-1", "author-1")).thenReturn(false);
        assertThatThrownBy(() -> postSupportService.validatePostVisibility(post, "viewer-1"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.POST_ACCESS_DENIED));

        // 5. PRIVATE rejects non-owner
        post.setVisibility(PostVisibility.PRIVATE);
        assertThatThrownBy(() -> postSupportService.validatePostVisibility(post, "viewer-1"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.POST_ACCESS_DENIED));
    }
}
