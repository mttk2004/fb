package com.facebookmini.post.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostComment;
import com.facebookmini.post.repository.CommentLikeRepository;
import com.facebookmini.post.repository.PostCommentRepository;
import com.facebookmini.post.repository.PostLikeRepository;
import com.facebookmini.post.repository.PostRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostLikeServiceCoverageTest {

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

    @InjectMocks
    private PostLikeService likeService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(likeService, "countCacheTtl", Duration.ofHours(24));
        lenient().when(redisTemplate.opsForValue()).thenReturn(valueOperations);
    }

    @Test
    @DisplayName("getPostLikes returns empty page when 0 likes and enriched page when populated")
    void getPostLikes_emptyAndPopulated() {
        Post post = new Post();
        post.setId("p-1");
        post.setUserId("owner");
        when(postRepository.findById("p-1")).thenReturn(Optional.of(post));

        // 0 likes
        when(valueOperations.get(anyString())).thenReturn(0L);
        PagedResponse<AuthorSummary> empty = likeService.getPostLikes("p-1", "viewer", 0, 10);
        assertThat(empty.content()).isEmpty();
        assertThat(empty.totalElements()).isZero();

        // 2 likes
        when(valueOperations.get(anyString())).thenReturn("2");
        when(postLikeRepository.findLikedUserIds("p-1", 10, 0L)).thenReturn(List.of("u-1", "u-2"));
        when(postSupportService.resolveAuthorMap(List.of("u-1", "u-2")))
                .thenReturn(Map.of("u-1", new AuthorSummary("u-1", "kiet", "Kiet", null, true)));

        PagedResponse<AuthorSummary> populated = likeService.getPostLikes("p-1", "viewer", 0, 10);
        assertThat(populated.content()).hasSize(2);
        assertThat(populated.content().get(0).displayName()).isEqualTo("Kiet");
        assertThat(populated.content().get(1).id()).isEqualTo("u-2");
    }

    @Test
    @DisplayName("getCommentLikes and getCommentLikesCount validate ownership and paginate")
    void getCommentLikes_andCount() {
        PostComment comment = new PostComment();
        comment.setId("c-1");
        comment.setPostId("p-1");

        Post post = new Post();
        post.setId("p-1");
        post.setUserId("owner");

        when(postCommentRepository.findById("c-1")).thenReturn(Optional.of(comment));
        when(postRepository.findById("p-1")).thenReturn(Optional.of(post));
        when(valueOperations.get(anyString())).thenReturn(1L);
        when(commentLikeRepository.findLikedUserIds("c-1", 10, 0L)).thenReturn(List.of("u-1"));
        when(postSupportService.resolveAuthorMap(List.of("u-1"))).thenReturn(Collections.emptyMap());

        PagedResponse<AuthorSummary> resp = likeService.getCommentLikes("p-1", "c-1", "viewer", 0, 10);
        assertThat(resp.content()).hasSize(1);
        assertThat(likeService.getCommentLikesCount("p-1", "c-1", "viewer")).isEqualTo(1L);

        // Wrong postId rejected
        assertThatThrownBy(() -> likeService.getCommentLikes("wrong-post", "c-1", "viewer", 0, 10))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.COMMENT_NOT_FOUND));
    }

    @Test
    @DisplayName("batch counts, liked checks, and cleanup helpers cover cache hits, DB misses, and guards")
    void batchCountsAndCleanupHelpers() {
        // Empty guards
        assertThat(likeService.getCommentLikesCounts(Collections.emptyList())).isEmpty();
        assertThat(likeService.getLikesCounts(null)).isEmpty();
        assertThat(likeService.findLikedCommentIds("", List.of("c-1"))).isEmpty();
        assertThat(likeService.getLikedPostIds(null, List.of("p-1"))).isEmpty();
        assertThat(likeService.isLikedByUser(null, "u-1")).isFalse();

        // Batch post likes counts (hit + miss)
        when(valueOperations.multiGet(anyCollection())).thenReturn(Arrays.asList(10, "invalid"));
        when(postLikeRepository.countBatch(List.of("p-2"))).thenReturn(Map.of("p-2", 4L));
        Map<String, Long> postCounts = likeService.getLikesCounts(List.of("p-1", "p-2"));
        assertThat(postCounts).containsEntry("p-1", 10L).containsEntry("p-2", 4L);

        // Batch comment likes counts (hit + miss)
        when(valueOperations.multiGet(anyCollection())).thenReturn(Arrays.asList(null, 3L));
        when(commentLikeRepository.countBatch(List.of("c-1"))).thenReturn(Map.of("c-1", 2L));
        Map<String, Long> commentCounts = likeService.getCommentLikesCounts(List.of("c-1", "c-2"));
        assertThat(commentCounts).containsEntry("c-1", 2L).containsEntry("c-2", 3L);

        // Liked IDs & single check
        when(postLikeRepository.findLikedPostIds("u-1", List.of("p-1"))).thenReturn(Set.of("p-1"));
        when(postLikeRepository.isLikedByUser("p-1", "u-1")).thenReturn(true);
        when(commentLikeRepository.findLikedCommentIds("u-1", List.of("c-1"))).thenReturn(Set.of("c-1"));
        assertThat(likeService.getLikedPostIds("u-1", List.of("p-1"))).containsExactly("p-1");
        assertThat(likeService.isLikedByUser("p-1", "u-1")).isTrue();
        assertThat(likeService.findLikedCommentIds("u-1", List.of("c-1"))).containsExactly("c-1");

        // Cleanups
        likeService.cleanupPostLikes("p-1");
        likeService.cleanupCommentLikes("c-1");
        likeService.cleanupCommentLikesBatch(Collections.emptyList());
        likeService.cleanupCommentLikesBatch(List.of("c-1", "c-2"));

        verify(postLikeRepository).deleteAllByPostId("p-1");
        verify(commentLikeRepository).deleteAllByCommentId("c-1");
        verify(commentLikeRepository).deleteAllByCommentIds(List.of("c-1", "c-2"));
    }
}
