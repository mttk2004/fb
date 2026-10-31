package com.facebookmini.post.service;

import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.dto.CommentResponse;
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

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostCommentServiceGetTest {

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
    @DisplayName("getComment should return CommentResponse when comment and post exist and match")
    void testGetComment_success() {
        PostComment comment = new PostComment();
        comment.setId("comment-1");
        comment.setPostId("post-1");
        comment.setUserId("user-1");
        comment.setContent("Hello world");

        Post post = new Post();
        post.setId("post-1");
        post.setUserId("author-1");

        AuthorSummary author = new AuthorSummary("user-1", "John", "http://avatar.png");

        when(postCommentRepository.findById("comment-1")).thenReturn(Optional.of(comment));
        when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
        when(postSupportService.resolveAuthorMap(Set.of("user-1"))).thenReturn(Map.of("user-1", author));
        when(postCommentRepository.countRepliesBatchByParentIds(List.of("comment-1"))).thenReturn(Collections.emptyList());
        when(postLikeService.getCommentLikesCounts(List.of("comment-1"))).thenReturn(Map.of("comment-1", 5L));
        when(postLikeService.findLikedCommentIds("viewer-1", List.of("comment-1"))).thenReturn(Set.of("comment-1"));

        CommentResponse response = postCommentService.getComment("post-1", "comment-1", "viewer-1");

        assertNotNull(response);
        assertEquals("comment-1", response.id());
        assertEquals("Hello world", response.content());
        assertEquals(5L, response.likesCount());
        assertTrue(response.isLikedByMe());
        verify(postSupportService).validatePostVisibility(post, "viewer-1");
    }

    @Test
    @DisplayName("getComment should throw COMMENT_NOT_FOUND when comment does not exist")
    void testGetComment_commentNotFound() {
        when(postCommentRepository.findById("comment-missing")).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () ->
                postCommentService.getComment("post-1", "comment-missing", "viewer-1")
        );
        assertEquals(ErrorCode.COMMENT_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("getComment should throw COMMENT_NOT_FOUND when comment's postId does not match")
    void testGetComment_postIdMismatch() {
        PostComment comment = new PostComment();
        comment.setId("comment-1");
        comment.setPostId("post-OTHER");

        when(postCommentRepository.findById("comment-1")).thenReturn(Optional.of(comment));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                postCommentService.getComment("post-1", "comment-1", "viewer-1")
        );
        assertEquals(ErrorCode.COMMENT_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("getComment should throw POST_NOT_FOUND when post does not exist")
    void testGetComment_postNotFound() {
        PostComment comment = new PostComment();
        comment.setId("comment-1");
        comment.setPostId("post-1");

        when(postCommentRepository.findById("comment-1")).thenReturn(Optional.of(comment));
        when(postRepository.findById("post-1")).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () ->
                postCommentService.getComment("post-1", "comment-1", "viewer-1")
        );
        assertEquals(ErrorCode.POST_NOT_FOUND, ex.getErrorCode());
    }
}
