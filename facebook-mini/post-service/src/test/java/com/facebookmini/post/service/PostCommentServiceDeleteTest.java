package com.facebookmini.post.service;

import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostComment;
import com.facebookmini.post.repository.PostCommentRepository;
import com.facebookmini.post.repository.PostRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostCommentServiceDeleteTest {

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

    private PostCommentService postCommentService;

    @BeforeEach
    void setUp() {
        postCommentService = new PostCommentService(
                postRepository,
                postCommentRepository,
                postLikeService,
                postSupportService,
                redisTemplate
        );
    }

    @Test
    @DisplayName("deleteComment should throw POST_NOT_FOUND when post does not exist")
    void testDeleteCommentPostNotFound() {
        when(postRepository.findById("post-1")).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () ->
                postCommentService.deleteComment("post-1", "comment-1", "user-1")
        );

        assertEquals(ErrorCode.POST_NOT_FOUND, ex.getErrorCode());
        verify(postRepository, never()).existsById(any());
        verifyNoInteractions(postCommentRepository);
    }

    @Test
    @DisplayName("deleteComment should throw COMMENT_NOT_FOUND when comment does not exist")
    void testDeleteCommentNotFound() {
        Post post = new Post();
        post.setId("post-1");
        post.setUserId("author-post");
        when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
        when(postCommentRepository.findById("comment-1")).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () ->
                postCommentService.deleteComment("post-1", "comment-1", "user-1")
        );

        assertEquals(ErrorCode.COMMENT_NOT_FOUND, ex.getErrorCode());
        verify(postRepository, times(1)).findById("post-1");
        verify(postRepository, never()).existsById(any());
    }

    @Test
    @DisplayName("deleteComment should throw COMMENT_NOT_FOUND when comment belongs to different post")
    void testDeleteCommentMismatchPost() {
        Post post = new Post();
        post.setId("post-1");
        post.setUserId("author-post");

        PostComment comment = new PostComment();
        comment.setId("comment-1");
        comment.setPostId("post-other");
        comment.setUserId("user-1");

        when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
        when(postCommentRepository.findById("comment-1")).thenReturn(Optional.of(comment));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                postCommentService.deleteComment("post-1", "comment-1", "user-1")
        );

        assertEquals(ErrorCode.COMMENT_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("deleteComment should throw FORBIDDEN when user is neither comment author nor post owner")
    void testDeleteCommentForbidden() {
        Post post = new Post();
        post.setId("post-1");
        post.setUserId("author-post");

        PostComment comment = new PostComment();
        comment.setId("comment-1");
        comment.setPostId("post-1");
        comment.setUserId("author-comment");

        when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
        when(postCommentRepository.findById("comment-1")).thenReturn(Optional.of(comment));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                postCommentService.deleteComment("post-1", "comment-1", "random-user")
        );

        assertEquals(ErrorCode.FORBIDDEN, ex.getErrorCode());
    }

    @Test
    @DisplayName("deleteComment should succeed when caller is comment author with single post query")
    void testDeleteCommentSuccessByCommentAuthor() {
        Post post = new Post();
        post.setId("post-1");
        post.setUserId("author-post");

        PostComment comment = new PostComment();
        comment.setId("comment-1");
        comment.setPostId("post-1");
        comment.setUserId("author-comment");

        when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
        when(postCommentRepository.findById("comment-1")).thenReturn(Optional.of(comment));
        when(postCommentRepository.findIdsByParentId("comment-1")).thenReturn(Collections.emptyList());
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        assertDoesNotThrow(() ->
                postCommentService.deleteComment("post-1", "comment-1", "author-comment")
        );

        verify(postRepository, times(1)).findById("post-1");
        verify(postRepository, never()).existsById(any());
        verify(postLikeService).cleanupCommentLikesBatch(List.of("comment-1"));
        verify(postCommentRepository).softDelete("comment-1", "author-comment");
        verify(redisTemplate).delete(anyList());
        verify(valueOperations, times(2)).increment(anyString());
    }

    @Test
    @DisplayName("deleteComment should succeed when caller is post owner deleting another user's comment")
    void testDeleteCommentSuccessByPostOwner() {
        Post post = new Post();
        post.setId("post-1");
        post.setUserId("author-post");

        PostComment comment = new PostComment();
        comment.setId("comment-1");
        comment.setPostId("post-1");
        comment.setUserId("author-comment");

        when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
        when(postCommentRepository.findById("comment-1")).thenReturn(Optional.of(comment));
        when(postCommentRepository.findIdsByParentId("comment-1")).thenReturn(Collections.emptyList());
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        assertDoesNotThrow(() ->
                postCommentService.deleteComment("post-1", "comment-1", "author-post")
        );

        verify(postRepository, times(1)).findById("post-1");
        verify(postRepository, never()).existsById(any());
        verify(postCommentRepository).softDelete("comment-1", "author-post");
        verify(valueOperations, times(1)).increment(anyString());
    }
}
