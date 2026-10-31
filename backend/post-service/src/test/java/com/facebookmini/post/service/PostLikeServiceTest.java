package com.facebookmini.post.service;

import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.common.outbox.OutboxEventType;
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
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostLikeServiceTest {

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
    }

    @Test
    @DisplayName("likePost should publish NotificationEvent with targetId = postId")
    void testLikePost_publishesNotificationWithPostId() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        Post post = new Post();
        post.setId("post-100");
        post.setUserId("author-1");

        when(postRepository.findById("post-100")).thenReturn(Optional.of(post));
        when(postLikeRepository.like("post-100", "user-liker")).thenReturn(true);
        when(postSupportService.resolveAuthorSummary("user-liker"))
                .thenReturn(new AuthorSummary("user-liker", "Liker", "http://avatar.url"));

        postLikeService.likePost("post-100", "user-liker");

        ArgumentCaptor<NotificationEvent> eventCaptor = ArgumentCaptor.forClass(NotificationEvent.class);
        verify(postSupportService).saveOutboxEvent(eq("author-1"), eq(OutboxEventType.NOTIFICATION), eventCaptor.capture());

        NotificationEvent event = eventCaptor.getValue();
        assertNotNull(event);
        assertEquals("author-1", event.recipientId());
        assertEquals("user-liker", event.actorId());
        assertEquals(NotificationType.LIKE, event.actionType());
        assertEquals("post-100", event.targetId());
    }

    @Test
    @DisplayName("likeComment should publish NotificationEvent with targetId = postId for consistent navigation")
    void testLikeComment_publishesNotificationWithPostId() {
        Post post = new Post();
        post.setId("post-100");
        post.setUserId("post-owner");

        PostComment comment = new PostComment();
        comment.setId("comment-200");
        comment.setPostId("post-100");
        comment.setUserId("comment-owner");

        when(postCommentRepository.findById("comment-200")).thenReturn(Optional.of(comment));
        when(postRepository.findById("post-100")).thenReturn(Optional.of(post));
        when(commentLikeRepository.like("comment-200", "user-liker")).thenReturn(true);
        when(postSupportService.resolveAuthorSummary("user-liker"))
                .thenReturn(new AuthorSummary("user-liker", "Liker", "http://avatar.url"));

        postLikeService.likeComment("post-100", "comment-200", "user-liker");

        ArgumentCaptor<NotificationEvent> eventCaptor = ArgumentCaptor.forClass(NotificationEvent.class);
        verify(postSupportService).saveOutboxEvent(eq("comment-owner"), eq(OutboxEventType.NOTIFICATION), eventCaptor.capture());

        NotificationEvent event = eventCaptor.getValue();
        assertNotNull(event);
        assertEquals("comment-owner", event.recipientId());
        assertEquals("user-liker", event.actorId());
        assertEquals(NotificationType.LIKE_COMMENT, event.actionType());
        // Verify targetId is postId so frontend can navigate to /posts/{postId}
        assertEquals("post-100", event.targetId());
    }
}
