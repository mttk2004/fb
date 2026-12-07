package com.facebookmini.post.service;

import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.dto.CursorPagedResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.event.PostSearchAction;
import com.facebookmini.common.event.PostSearchEvent;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.post.client.FriendshipClient;
import com.facebookmini.post.constant.PostConstants;
import com.facebookmini.post.dto.AdminCommentResponse;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.dto.CreateCommentRequest;
import com.facebookmini.post.dto.CreatePostRequest;
import com.facebookmini.post.dto.PostResponse;
import com.facebookmini.post.dto.UpdateCommentRequest;
import com.facebookmini.post.dto.UpdatePostRequest;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostComment;
import com.facebookmini.post.entity.PostVisibility;
import com.facebookmini.post.repository.AuthorProfileCacheRepository;
import com.facebookmini.post.repository.PostCommentRepository;
import com.facebookmini.post.repository.PostOutboxEventRepository;
import com.facebookmini.post.repository.PostRepository;
import com.facebookmini.post.util.FeedCursorHelper;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostServicePolicyTest {

    @Mock
    private PostRepository postRepository;
    @Mock
    private PostCommentRepository postCommentRepository;
    @Mock
    private PostSupportService postSupportService;
    @Mock
    private PostLikeService postLikeService;
    @Mock
    private PostCommentService postCommentServiceMock;
    @Mock
    private RedisTemplate<String, Object> redisTemplate;
    @Mock
    private ValueOperations<String, Object> valueOperations;
    @Mock
    private FriendshipClient friendshipClient;

    private PostService postService;
    private PostCommentService realCommentService;
    private PostSupportService realSupportService;

    @BeforeEach
    void setUp() {
        postService = new PostService(
                postRepository,
                postSupportService,
                postLikeService,
                postCommentServiceMock,
                redisTemplate,
                friendshipClient
        );
        ReflectionTestUtils.setField(postService, "feedCacheTtl", Duration.ofSeconds(60));

        realCommentService = new PostCommentService(
                postRepository,
                postCommentRepository,
                postLikeService,
                postSupportService,
                redisTemplate
        );
        ReflectionTestUtils.setField(realCommentService, "countCacheTtl", Duration.ofHours(24));

        realSupportService = new PostSupportService(
                postRepository,
                mock(AuthorProfileCacheRepository.class),
                mock(PostOutboxEventRepository.class),
                mock(OutboxEventPublisherHelper.class),
                mock(ApplicationEventPublisher.class),
                friendshipClient
        );
    }

    @AfterEach
    void tearDown() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
        TransactionSynchronizationManager.setActualTransactionActive(false);
    }

    private Post post(String id, String userId, PostVisibility visibility, Instant createdAt) {
        Post p = new Post();
        p.setId(id);
        p.setUserId(userId);
        p.setContent("Post " + id);
        p.setVisibility(visibility);
        p.setCreatedAt(createdAt);
        p.setUpdatedAt(createdAt);
        return p;
    }

    @Test
    @DisplayName("deletePostByAdmin soft-deletes as admin, cleans up comments/likes, emits DELETED search event, evicts author's feed")
    void deletePostByAdmin_cascadesAndEvictsAuthorCache() {
        Post existing = post("p-10", "author-1", PostVisibility.PUBLIC, Instant.now());
        when(postRepository.findById("p-10")).thenReturn(Optional.of(existing));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        postService.deletePostByAdmin("p-10", "admin-system-id");

        verify(postRepository).softDelete("p-10", "admin-system-id");
        verify(postCommentServiceMock).cleanupCommentsForPost("p-10", "admin-system-id");
        verify(postLikeService).cleanupPostLikes("p-10");

        ArgumentCaptor<PostSearchEvent> eventCaptor = ArgumentCaptor.forClass(PostSearchEvent.class);
        verify(postSupportService).saveOutboxEvent(eq("p-10"), eq(OutboxEventType.POST_SEARCH), eventCaptor.capture());
        assertThat(eventCaptor.getValue().action()).isEqualTo(PostSearchAction.DELETED);
        assertThat(eventCaptor.getValue().userId()).isEqualTo("author-1");
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "author-1");
    }

    @Test
    @DisplayName("deletePostByAdmin throws POST_NOT_FOUND when post missing; deletePost rejects non-owner with FORBIDDEN")
    void deletePost_notFoundAndOwnershipCheck() {
        when(postRepository.findById("missing")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> postService.deletePostByAdmin("missing", "admin-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.POST_NOT_FOUND);

        Post existing = post("p-11", "owner-1", PostVisibility.PUBLIC, Instant.now());
        when(postRepository.findById("p-11")).thenReturn(Optional.of(existing));
        assertThatThrownBy(() -> postService.deletePost("p-11", "attacker-2"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FORBIDDEN);
        verify(postRepository, never()).softDelete(anyString(), anyString());
    }

    @Test
    @DisplayName("getAllPostsForAdmin and getPostByIdForAdmin return PRIVATE posts enriched with null viewer")
    void adminReadMethods_returnEnrichedPrivatePosts() {
        Post p = post("p-priv", "u-1", PostVisibility.PRIVATE, Instant.now());
        when(postRepository.findAll(any(Pageable.class))).thenReturn(new PageImpl<>(List.of(p)));
        when(postRepository.findById("p-priv")).thenReturn(Optional.of(p));
        when(postSupportService.resolveAuthorMap(Set.of("u-1"))).thenReturn(Map.of());
        when(postLikeService.getLikesCounts(List.of("p-priv"))).thenReturn(Map.of("p-priv", 3L));
        when(postCommentServiceMock.getCommentsCounts(List.of("p-priv"))).thenReturn(Map.of("p-priv", 1L));
        when(postLikeService.getLikedPostIds(null, List.of("p-priv"))).thenReturn(Set.of());

        PagedResponse<PostResponse> all = postService.getAllPostsForAdmin(0, 10);
        assertThat(all.content()).hasSize(1);
        assertThat(all.content().getFirst().visibility()).isEqualTo("PRIVATE");
        assertThat(all.content().getFirst().likesCount()).isEqualTo(3L);

        PostResponse single = postService.getPostByIdForAdmin("p-priv");
        assertThat(single.id()).isEqualTo("p-priv");
        assertThat(single.isLikedByMe()).isFalse();
    }

    @Test
    @DisplayName("getNewsFeed returns cached CursorPagedResponse on Redis cache hit without querying DB")
    void getNewsFeed_returnsCacheHit() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(RedisCacheConstants.FEED_VERSION_PREFIX + "u-1")).thenReturn("7");
        CursorPagedResponse<PostResponse> cached = CursorPagedResponse.of(List.of(), null, false, 10);
        when(valueOperations.get(RedisCacheConstants.FEED_CACHE_PREFIX + "u-1:v7:c:" + PostConstants.INITIAL_FEED_CURSOR + ":size:10"))
                .thenReturn(cached);

        CursorPagedResponse<PostResponse> res = postService.getNewsFeed("u-1", null, 10);
        assertThat(res).isSameAs(cached);
        verifyNoInteractions(postRepository);
    }

    @Test
    @DisplayName("getNewsFeed paginates first page (hasMore + nextCursor) and decodes cursor for next page")
    void getNewsFeed_firstAndNextPagePagination() {
        Instant t1 = Instant.parse("2026-12-02T10:00:00Z");
        Instant t2 = Instant.parse("2026-12-01T10:00:00Z");
        Post p1 = post("p-1", "u-1", PostVisibility.PUBLIC, t1);
        Post p2 = post("p-2", "u-2", PostVisibility.PUBLIC, t2);

        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(RedisCacheConstants.FEED_VERSION_PREFIX + "u-1")).thenReturn("not-a-number");
        when(postRepository.getNewsFeedFirstPage("u-1", 2)).thenReturn(List.of(p1, p2));
        when(postSupportService.resolveAuthorMap(any())).thenReturn(Map.of());
        when(postLikeService.getLikesCounts(any())).thenReturn(Map.of());
        when(postCommentServiceMock.getCommentsCounts(any())).thenReturn(Map.of());
        when(postLikeService.getLikedPostIds(eq("u-1"), any())).thenReturn(Set.of("p-1"));

        // size=0 gets clamped to MIN_FEED_SIZE (1) -> queryLimit=2
        CursorPagedResponse<PostResponse> first = postService.getNewsFeed("u-1", "   ", 0);
        assertThat(first.content()).hasSize(1);
        assertThat(first.hasMore()).isTrue();
        assertThat(first.nextCursor()).isNotBlank();
        assertThat(first.content().getFirst().isLikedByMe()).isTrue();

        // Next page with encoded cursor
        when(postRepository.getNewsFeedNextPage("u-1", t1, "p-1", 2)).thenReturn(List.of(p2));
        CursorPagedResponse<PostResponse> next = postService.getNewsFeed("u-1", first.nextCursor(), 1);
        assertThat(next.content()).hasSize(1);
        assertThat(next.content().getFirst().id()).isEqualTo("p-2");
        assertThat(next.hasMore()).isFalse();
        assertThat(next.nextCursor()).isNull();
    }

    @Test
    @DisplayName("getUserPosts enforces blank targetUserId, guest PUBLIC-only, self shortcut, and block privacy")
    void getUserPosts_enforcesVisibilityAndBlockPolicies() {
        assertThatThrownBy(() -> postService.getUserPosts("  ", "u-1", 0, 10))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.USER_NOT_FOUND);

        // Guest only sees PUBLIC posts
        when(postRepository.findByUserIdAndVisibilityOrderByCreatedAtDesc(eq("target"), eq(PostVisibility.PUBLIC), any()))
                .thenReturn(new PageImpl<>(List.of()));
        PagedResponse<PostResponse> guestRes = postService.getUserPosts("target", null, 0, 10);
        assertThat(guestRes.content()).isEmpty();
        verifyNoInteractions(friendshipClient);

        // Blocked logged-in viewer gets TARGET_USER_BLOCKED
        when(friendshipClient.isBlocked("viewer", "target")).thenReturn(true);
        assertThatThrownBy(() -> postService.getUserPosts("target", "viewer", 0, 10))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.TARGET_USER_BLOCKED);

        // Self skips isBlocked call
        when(postRepository.getUserPosts(eq("u-self"), eq("u-self"), any())).thenReturn(new PageImpl<>(List.of()));
        postService.getUserPosts("u-self", "u-self", 0, 10);
        verify(friendshipClient, never()).isBlocked("u-self", "u-self");
    }

    @Test
    @DisplayName("createPost registers afterCommit cache eviction inside active transaction and handles hashtag Redis failure")
    void createPost_transactionSyncAndHashtagEviction() {
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);

        when(postRepository.save(any(Post.class))).thenAnswer(inv -> {
            Post saved = inv.getArgument(0);
            saved.setId("p-new");
            saved.setCreatedAt(Instant.now());
            return saved;
        });
        when(postSupportService.resolveAuthorSummary("u-1"))
                .thenReturn(new AuthorSummary("u-1", "alice", "Alice", null, false));
        when(redisTemplate.delete("posts:trending_hashtags:limit:6")).thenThrow(new RuntimeException("Redis glitch"));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        CreatePostRequest req = new CreatePostRequest("Hello #Orbi!", PostVisibility.PUBLIC, List.of("img.jpg"));
        PostResponse res = postService.createPost("u-1", req);

        assertThat(res.id()).isEqualTo("p-new");
        verify(valueOperations, never()).increment(anyString());

        for (TransactionSynchronization sync : TransactionSynchronizationManager.getSynchronizations()) {
            sync.afterCommit();
        }
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "u-1");
    }

    @Test
    @DisplayName("updatePost enforces ownership, non-empty invariant, and preserves null DTO fields")
    void updatePost_policyBranches() {
        Post existing = post("p-20", "owner-1", PostVisibility.PUBLIC, Instant.now());
        existing.setMediaUrls(List.of("a.png"));
        when(postRepository.findById("p-20")).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> postService.updatePost("p-20", "stranger", new UpdatePostRequest("hack", PostVisibility.PUBLIC, null)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FORBIDDEN);

        assertThatThrownBy(() -> postService.updatePost("p-20", "owner-1", new UpdatePostRequest("   ", PostVisibility.PUBLIC, List.of())))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.POST_CONTENT_EMPTY);

        // Null content/media keeps old values; changing visibility alone marks isEdited = true
        when(postRepository.save(any(Post.class))).thenAnswer(inv -> inv.getArgument(0));
        when(postSupportService.resolveAuthorSummary("owner-1")).thenReturn(AuthorSummary.defaultFor("owner-1"));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        PostResponse updated = postService.updatePost("p-20", "owner-1", new UpdatePostRequest(null, PostVisibility.PRIVATE, null));
        assertThat(updated.isEdited()).isTrue();
        assertThat(updated.content()).isEqualTo("Post p-20");
        assertThat(updated.mediaUrls()).containsExactly("a.png");
        assertThat(updated.visibility()).isEqualTo("PRIVATE");
    }

    @Test
    @DisplayName("PostSupportService.validatePostVisibility enforces block, PUBLIC, FRIENDS_ONLY, and PRIVATE rules")
    void validatePostVisibility_matrix() {
        Post pub = post("p-pub", "author", PostVisibility.PUBLIC, Instant.now());
        Post friends = post("p-fr", "author", PostVisibility.FRIENDS_ONLY, Instant.now());
        Post priv = post("p-pr", "author", PostVisibility.PRIVATE, Instant.now());

        // Owner always allowed without calling friendshipClient
        realSupportService.validatePostVisibility(priv, "author");
        verifyNoInteractions(friendshipClient);

        // Guest allowed on PUBLIC, rejected on FRIENDS_ONLY and PRIVATE
        realSupportService.validatePostVisibility(pub, null);
        assertThatThrownBy(() -> realSupportService.validatePostVisibility(friends, "  "))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.POST_ACCESS_DENIED);
        assertThatThrownBy(() -> realSupportService.validatePostVisibility(priv, null))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.POST_ACCESS_DENIED);

        // Blocked viewer denied even on PUBLIC
        when(friendshipClient.isBlocked("blocked-viewer", "author")).thenReturn(true);
        assertThatThrownBy(() -> realSupportService.validatePostVisibility(pub, "blocked-viewer"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.TARGET_USER_BLOCKED);

        // Non-blocked friend allowed on FRIENDS_ONLY, denied on PRIVATE
        when(friendshipClient.isBlocked("friend-1", "author")).thenReturn(false);
        when(postRepository.areFriends("friend-1", "author")).thenReturn(true);
        realSupportService.validatePostVisibility(friends, "friend-1");
        assertThatThrownBy(() -> realSupportService.validatePostVisibility(priv, "friend-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.POST_ACCESS_DENIED);

        // Stranger denied on FRIENDS_ONLY
        when(friendshipClient.isBlocked("stranger", "author")).thenReturn(false);
        when(postRepository.areFriends("stranger", "author")).thenReturn(false);
        assertThatThrownBy(() -> realSupportService.validatePostVisibility(friends, "stranger"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.POST_ACCESS_DENIED);
    }

    @Test
    @DisplayName("P2: PostCommentService.updateComment must reject blocked commenter or viewer who lost post visibility")
    void updateComment_shouldRejectWhenBlockedOrNoLongerVisible() {
        Post targetPost = post("p-1", "author-1", PostVisibility.PUBLIC, Instant.now());
        when(postRepository.findById("p-1")).thenReturn(Optional.of(targetPost));
        doThrow(new BusinessException(ErrorCode.TARGET_USER_BLOCKED))
                .when(postSupportService).validatePostVisibility(targetPost, "commenter-1");

        assertThatThrownBy(() -> realCommentService.updateComment(
                "p-1", "c-1", "commenter-1", new UpdateCommentRequest("sneaky edit")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.TARGET_USER_BLOCKED);

        verify(postCommentRepository, never()).save(any());
    }

    @Test
    @DisplayName("PostCommentService enforces 1-level nesting, cross-post isolation, admin tree build, and admin cascade delete")
    void commentService_nestingCrossPostAndAdminModeration() {
        Post p = post("p-1", "author-1", PostVisibility.PUBLIC, Instant.now());
        when(postRepository.findById("p-1")).thenReturn(Optional.of(p));

        // Cross-post parentId rejected
        PostComment otherPostComment = new PostComment();
        otherPostComment.setId("c-other");
        otherPostComment.setPostId("p-999");
        when(postCommentRepository.findById("c-other")).thenReturn(Optional.of(otherPostComment));
        assertThatThrownBy(() -> realCommentService.comment("p-1", "u-2", new CreateCommentRequest("hi", "c-other")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.COMMENT_NOT_FOUND);

        // 2nd-level nested reply rejected
        PostComment childComment = new PostComment();
        childComment.setId("c-child");
        childComment.setPostId("p-1");
        childComment.setParentId("c-root");
        when(postCommentRepository.findById("c-child")).thenReturn(Optional.of(childComment));
        assertThatThrownBy(() -> realCommentService.comment("p-1", "u-2", new CreateCommentRequest("deep", "c-child")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.COMMENT_DEPTH_EXCEEDED);

        // Admin delete root cleans up child likes and evicts both author & post owner feed caches
        PostComment root = new PostComment();
        root.setId("c-root");
        root.setPostId("p-1");
        root.setUserId("u-2");
        when(postCommentRepository.findById("c-root")).thenReturn(Optional.of(root));
        when(postCommentRepository.findIdsByParentId("c-root")).thenReturn(List.of("c-child"));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        realCommentService.deleteCommentByAdmin("p-1", "c-root", "admin-1");
        verify(postLikeService).cleanupCommentLikesBatch(List.of("c-root", "c-child"));
        verify(postCommentRepository).softDelete("c-root", "admin-1");
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "u-2");
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "author-1");

        // Admin comment tree handles normal reply + orphan reply whose parent is absent
        PostComment orphan = new PostComment();
        orphan.setId("c-orphan");
        orphan.setPostId("p-1");
        orphan.setUserId("u-3");
        orphan.setParentId("deleted-parent");
        orphan.setContent("Orphan");
        childComment.setUserId("u-3");
        childComment.setContent("Reply");
        root.setContent("Root");

        when(postRepository.existsById("p-1")).thenReturn(true);
        when(postCommentRepository.findByPostIdOrderByCreatedAtAsc(eq("p-1"), any()))
                .thenReturn(new PageImpl<>(List.of(root, childComment, orphan)));
        when(postSupportService.resolveAuthorMap(any())).thenReturn(Map.of());

        List<AdminCommentResponse> tree = realCommentService.getAllCommentsForAdmin("p-1");
        assertThat(tree).hasSize(2);
        assertThat(tree.get(0).replies()).hasSize(1);
        assertThat(tree.get(1).id()).isEqualTo("c-orphan");
    }

    @Test
    @DisplayName("getFeedVersion parses Number cleanly via getNewsFeed cache key")
    void getNewsFeed_parsesNumericFeedVersion() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(RedisCacheConstants.FEED_VERSION_PREFIX + "u-num")).thenReturn(42L);
        CursorPagedResponse<PostResponse> cached = CursorPagedResponse.of(List.of(), null, false, 5);
        String validCursor = FeedCursorHelper.encode(Instant.parse("2026-12-01T00:00:00Z"), "p-5");
        when(valueOperations.get(RedisCacheConstants.FEED_CACHE_PREFIX + "u-num:v42:c:" + validCursor + ":size:5"))
                .thenReturn(cached);

        assertThat(postService.getNewsFeed("u-num", validCursor, 5)).isSameAs(cached);
    }
}
