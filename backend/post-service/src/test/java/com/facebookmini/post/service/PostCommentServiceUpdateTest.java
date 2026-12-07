package com.facebookmini.post.service;

import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.dto.CommentResponse;
import com.facebookmini.post.dto.UpdateCommentRequest;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostComment;
import com.facebookmini.post.repository.PostCommentRepository;
import com.facebookmini.post.repository.PostRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.RedisTemplate;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostCommentServiceUpdateTest {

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
    @DisplayName("updateComment should set isEdited=true and return isEdited=true when comment content changes")
    void testUpdateCommentContentChanges() {
        PostComment comment = new PostComment();
        comment.setId("comment-1");
        comment.setPostId("post-1");
        comment.setUserId("user-1");
        comment.setContent("Old comment text");
        comment.setEdited(false);

        Post post = new Post();
        post.setId("post-1");
        post.setUserId("author-1");
        when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
        when(postCommentRepository.findById("comment-1")).thenReturn(Optional.of(comment));
        when(postCommentRepository.save(any(PostComment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(postSupportService.resolveAuthorSummary("user-1"))
                .thenReturn(new AuthorSummary("user-1", "User One", "http://avatar.url"));

        UpdateCommentRequest request = new UpdateCommentRequest("New edited comment text");

        CommentResponse response = postCommentService.updateComment("post-1", "comment-1", "user-1", request);

        assertNotNull(response);
        assertTrue(response.isEdited());
        ArgumentCaptor<PostComment> captor = ArgumentCaptor.forClass(PostComment.class);
        verify(postCommentRepository).save(captor.capture());
        assertTrue(captor.getValue().isEdited());
        assertEquals("New edited comment text", captor.getValue().getContent());
    }

    @Test
    @DisplayName("updateComment should keep isEdited=false when comment content is unchanged")
    void testUpdateCommentContentUnchanged() {
        PostComment comment = new PostComment();
        comment.setId("comment-1");
        comment.setPostId("post-1");
        comment.setUserId("user-1");
        comment.setContent("Same comment text");
        comment.setEdited(false);

        Post post = new Post();
        post.setId("post-1");
        post.setUserId("author-1");
        when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
        when(postCommentRepository.findById("comment-1")).thenReturn(Optional.of(comment));
        when(postCommentRepository.save(any(PostComment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(postSupportService.resolveAuthorSummary("user-1"))
                .thenReturn(new AuthorSummary("user-1", "User One", "http://avatar.url"));

        UpdateCommentRequest request = new UpdateCommentRequest("Same comment text");

        CommentResponse response = postCommentService.updateComment("post-1", "comment-1", "user-1", request);

        assertNotNull(response);
        assertFalse(response.isEdited());
        ArgumentCaptor<PostComment> captor = ArgumentCaptor.forClass(PostComment.class);
        verify(postCommentRepository).save(captor.capture());
        assertFalse(captor.getValue().isEdited());
    }
}
