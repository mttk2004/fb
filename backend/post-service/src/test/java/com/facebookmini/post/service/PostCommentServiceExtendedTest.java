package com.facebookmini.post.service;

import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.post.dto.AdminCommentResponse;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.dto.CommentCountProjection;
import com.facebookmini.post.dto.CommentResponse;
import com.facebookmini.post.dto.CreateCommentRequest;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostComment;
import com.facebookmini.post.repository.PostCommentRepository;
import com.facebookmini.post.repository.PostRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostCommentServiceExtendedTest {

    @Mock
    private PostRepository postRepository;
    @Mock
    private PostCommentRepository postCommentRepository;
    @Mock
    private PostLikeService postLikeService;
    @Mock
    private PostSupportService postSupportService;
    @Mock
    private RedisTemplate<String, Object> redisTemplate;
    @Mock
    private ValueOperations<String, Object> valueOperations;

    @InjectMocks
    private PostCommentService commentService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(commentService, "countCacheTtl", Duration.ofHours(24));
        lenient().when(redisTemplate.opsForValue()).thenReturn(valueOperations);
    }

    @Test
    @DisplayName("comment creates reply and notifies both post owner and parent comment author")
    void comment_replyNotifiesPostOwnerAndParentAuthor() {
        Post post = new Post();
        post.setId("p-1");
        post.setUserId("post-owner");

        PostComment parent = new PostComment();
        parent.setId("c-parent");
        parent.setPostId("p-1");
        parent.setUserId("parent-author");
        parent.setParentId(null);

        when(postRepository.findById("p-1")).thenReturn(Optional.of(post));
        when(postCommentRepository.findById("c-parent")).thenReturn(Optional.of(parent));
        when(postCommentRepository.save(any(PostComment.class))).thenAnswer(inv -> {
            PostComment c = inv.getArgument(0);
            c.setId("c-reply");
            return c;
        });
        when(postSupportService.resolveAuthorSummary("replier"))
                .thenReturn(new AuthorSummary("replier", "rep", "Replier", null, false));

        CommentResponse resp = commentService.comment("p-1", "replier", new CreateCommentRequest("Nice!", "c-parent"));

        assertThat(resp.id()).isEqualTo("c-reply");
        assertThat(resp.parentId()).isEqualTo("c-parent");
        verify(postSupportService).saveOutboxEvent(eq("post-owner"), eq(OutboxEventType.NOTIFICATION), any(NotificationEvent.class));
        verify(postSupportService).saveOutboxEvent(eq("parent-author"), eq(OutboxEventType.NOTIFICATION), any(NotificationEvent.class));
    }

    @Test
    @DisplayName("comment rejects nested reply deeper than 1 level and mismatched postId parent")
    void comment_depthExceededAndWrongPost() {
        Post post = new Post();
        post.setId("p-1");
        post.setUserId("owner");
        when(postRepository.findById("p-1")).thenReturn(Optional.of(post));

        PostComment childAsParent = new PostComment();
        childAsParent.setId("c-child");
        childAsParent.setPostId("p-1");
        childAsParent.setParentId("c-root");
        when(postCommentRepository.findById("c-child")).thenReturn(Optional.of(childAsParent));

        assertThatThrownBy(() -> commentService.comment("p-1", "u-1", new CreateCommentRequest("Too deep", "c-child")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.COMMENT_DEPTH_EXCEEDED));

        PostComment otherPostComment = new PostComment();
        otherPostComment.setId("c-other");
        otherPostComment.setPostId("p-999");
        when(postCommentRepository.findById("c-other")).thenReturn(Optional.of(otherPostComment));

        assertThatThrownBy(() -> commentService.comment("p-1", "u-1", new CreateCommentRequest("Wrong post", "c-other")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.COMMENT_NOT_FOUND));
    }

    @Test
    @DisplayName("deleteCommentByAdmin cleans parent and child likes, soft-deletes, and invalidates caches")
    void deleteCommentByAdmin_success() {
        Post post = new Post();
        post.setId("p-1");
        post.setUserId("post-owner");

        PostComment root = new PostComment();
        root.setId("c-1");
        root.setPostId("p-1");
        root.setUserId("commenter");
        root.setParentId(null);

        when(postRepository.findById("p-1")).thenReturn(Optional.of(post));
        when(postCommentRepository.findById("c-1")).thenReturn(Optional.of(root));
        when(postCommentRepository.findIdsByParentId("c-1")).thenReturn(List.of("c-reply-1"));

        commentService.deleteCommentByAdmin("p-1", "c-1", "admin-1");

        verify(postLikeService).cleanupCommentLikesBatch(List.of("c-1", "c-reply-1"));
        verify(postCommentRepository).softDelete("c-1", "admin-1");
        verify(valueOperations, times(2)).increment(anyString());
    }

    @Test
    @DisplayName("getAllCommentsForAdmin builds nested tree and keeps orphan replies at root")
    void getAllCommentsForAdmin_buildsTree() {
        PostComment root = new PostComment();
        root.setId("c-1");
        root.setPostId("p-1");
        root.setUserId("u-1");
        root.setContent("Root");
        root.setCreatedAt(Instant.now());

        PostComment reply = new PostComment();
        reply.setId("c-2");
        reply.setPostId("p-1");
        reply.setUserId("u-2");
        reply.setParentId("c-1");
        reply.setContent("Reply");
        reply.setCreatedAt(Instant.now());

        PostComment orphan = new PostComment();
        orphan.setId("c-3");
        orphan.setPostId("p-1");
        orphan.setUserId("u-1");
        orphan.setParentId("c-deleted-parent");
        orphan.setContent("Orphan");
        orphan.setCreatedAt(Instant.now());

        when(postRepository.existsById("p-1")).thenReturn(true);
        when(postCommentRepository.findByPostIdOrderByCreatedAtAsc(eq("p-1"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(root, reply, orphan)));
        when(postSupportService.resolveAuthorMap(anyCollection()))
                .thenReturn(Map.of("u-1", new AuthorSummary("u-1", "u1", "User 1", null, false)));

        List<AdminCommentResponse> tree = commentService.getAllCommentsForAdmin("p-1");

        assertThat(tree).hasSize(2);
        assertThat(tree.get(0).id()).isEqualTo("c-1");
        assertThat(tree.get(0).replies()).hasSize(1);
        assertThat(tree.get(0).replies().get(0).id()).isEqualTo("c-2");
        assertThat(tree.get(1).id()).isEqualTo("c-3");
    }

    @Test
    @DisplayName("getCommentsCount and getCommentsCounts combine Redis hits and DB fallback")
    void commentCounts_cacheHitAndMiss() {
        Post post = new Post();
        post.setId("p-1");
        post.setUserId("u-1");
        when(postRepository.findById("p-1")).thenReturn(Optional.of(post));

        // Cache hit with String value
        when(valueOperations.get(anyString())).thenReturn("7");
        assertThat(commentService.getCommentsCount("p-1", "u-1")).isEqualTo(7L);

        // Cache miss -> DB query + set
        when(valueOperations.get(anyString())).thenReturn(null);
        when(postCommentRepository.countByPostId("p-2")).thenReturn(4L);
        assertThat(commentService.getCommentsCount("p-2")).isEqualTo(4L);
        verify(valueOperations).set(contains("p-2"), eq(4L), eq(Duration.ofHours(24)));

        // Batch counts: empty + mixed hit/miss
        assertThat(commentService.getCommentsCounts(Collections.emptyList())).isEmpty();

        when(valueOperations.multiGet(anyCollection())).thenReturn(Arrays.asList(5, "bad-num"));
        CommentCountProjection proj = mock(CommentCountProjection.class);
        when(proj.getPostId()).thenReturn("p-2");
        when(proj.getCount()).thenReturn(3L);
        when(postCommentRepository.countBatchByPostIds(List.of("p-2"))).thenReturn(List.of(proj));

        Map<String, Long> counts = commentService.getCommentsCounts(List.of("p-1", "p-2"));
        assertThat(counts).containsEntry("p-1", 5L).containsEntry("p-2", 3L);
    }

    @Test
    @DisplayName("cleanupCommentsForPost cleans comment likes, soft-deletes comments, and clears cache")
    void cleanupCommentsForPost_success() {
        when(postCommentRepository.findIdsByPostId("p-1")).thenReturn(List.of("c-1", "c-2"));

        commentService.cleanupCommentsForPost("p-1", "u-1");

        verify(postLikeService).cleanupCommentLikesBatch(List.of("c-1", "c-2"));
        verify(postCommentRepository).softDeleteByPostId("p-1", "u-1");
        verify(redisTemplate).delete(contains("p-1"));
    }
}
