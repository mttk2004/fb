package com.facebookmini.post.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostComment;
import com.facebookmini.post.repository.CommentLikeRepository;
import com.facebookmini.post.repository.PostCommentRepository;
import com.facebookmini.post.repository.PostLikeRepository;
import com.facebookmini.post.repository.PostRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostLikeServiceExtendedTest {

    @Mock
    private PostRepository postRepository;
    @Mock
    private PostLikeRepository postLikeRepository;
    @Mock
    private CommentLikeRepository commentLikeRepository;
    @Mock
    private PostCommentRepository postCommentRepository;
    @Mock
    private PostSupportService postSupportService;
    @Mock
    private RedisTemplate<String, Object> redisTemplate;
    @Mock
    private ValueOperations<String, Object> valueOperations;

    private PostLikeService postLikeService;

    @BeforeEach
    void setUp() {
        postLikeService = new PostLikeService(
                postRepository,
                postLikeRepository,
                commentLikeRepository,
                postCommentRepository,
                postSupportService,
                redisTemplate
        );
        ReflectionTestUtils.setField(postLikeService, "countCacheTtl", Duration.ofHours(24));
    }

    private Post createPost(String id, String userId) {
        Post p = new Post();
        p.setId(id);
        p.setUserId(userId);
        return p;
    }

    private PostComment createComment(String id, String postId, String userId) {
        PostComment c = new PostComment();
        c.setId(id);
        c.setPostId(postId);
        c.setUserId(userId);
        return c;
    }

    @Test
    void likePost_byAnotherUser_invalidatesCacheAndSavesNotificationOutbox() {
        Post post = createPost("p1", "author-1");
        when(postRepository.findById("p1")).thenReturn(Optional.of(post));
        when(postLikeRepository.like("p1", "viewer-1")).thenReturn(true);
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(postSupportService.resolveAuthorSummary("viewer-1"))
                .thenReturn(new AuthorSummary("viewer-1", "viewer", "Viewer Name", null, false));

        postLikeService.likePost("p1", "viewer-1");

        verify(postSupportService).validatePostVisibility(post, "viewer-1");
        verify(redisTemplate).delete(contains("p1"));
        verify(valueOperations, times(2)).increment(anyString());
        verify(postSupportService).saveOutboxEvent(eq("author-1"), eq(OutboxEventType.NOTIFICATION), any());
    }

    @Test
    void unlikePost_whenPreviouslyLiked_evictsCountAndBumpsBothFeedVersions() {
        Post post = createPost("p1", "author-1");
        when(postLikeRepository.unlike("p1", "viewer-1")).thenReturn(true);
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(postRepository.findById("p1")).thenReturn(Optional.of(post));

        postLikeService.unlikePost("p1", "viewer-1");

        verify(redisTemplate).delete(contains("p1"));
        verify(valueOperations, times(2)).increment(anyString());
    }

    @Test
    void likeComment_whenBelongsToDifferentPost_throwsCommentNotFound() {
        PostComment comment = createComment("c1", "other-post", "u2");
        when(postCommentRepository.findById("c1")).thenReturn(Optional.of(comment));

        assertThatThrownBy(() -> postLikeService.likeComment("p1", "c1", "u1"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.COMMENT_NOT_FOUND);
    }

    @Test
    void likeAndUnlikeComment_success() {
        PostComment comment = createComment("c1", "p1", "author-c");
        Post post = createPost("p1", "author-p");
        when(postCommentRepository.findById("c1")).thenReturn(Optional.of(comment));
        when(postRepository.findById("p1")).thenReturn(Optional.of(post));
        when(commentLikeRepository.like("c1", "liker-1")).thenReturn(true);
        when(commentLikeRepository.unlike("c1", "liker-1")).thenReturn(true);
        when(postSupportService.resolveAuthorSummary("liker-1"))
                .thenReturn(new AuthorSummary("liker-1", "liker", "Liker", null, false));

        postLikeService.likeComment("p1", "c1", "liker-1");
        postLikeService.unlikeComment("p1", "c1", "liker-1");

        verify(postSupportService).saveOutboxEvent(eq("author-c"), eq(OutboxEventType.NOTIFICATION), any());
        verify(redisTemplate, times(2)).delete(contains("c1"));
    }

    @Test
    void getCommentLikes_returnsPagedAuthors() {
        PostComment comment = createComment("c1", "p1", "author-c");
        Post post = createPost("p1", "author-p");
        AuthorSummary liker = new AuthorSummary("u2", "john", "John Doe", null, true);

        when(postCommentRepository.findById("c1")).thenReturn(Optional.of(comment));
        when(postRepository.findById("p1")).thenReturn(Optional.of(post));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(contains("c1"))).thenReturn(1L);
        when(commentLikeRepository.findLikedUserIds("c1", 10, 0L)).thenReturn(List.of("u2"));
        when(postSupportService.resolveAuthorMap(List.of("u2"))).thenReturn(Map.of("u2", liker));

        PagedResponse<AuthorSummary> result = postLikeService.getCommentLikes("p1", "c1", "u1", 0, 10);

        assertThat(result.content()).hasSize(1);
        assertThat(result.content().get(0).username()).isEqualTo("john");
    }
}
