package com.facebookmini.post.service;

import com.facebookmini.post.client.FriendshipClient;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.dto.PostResponse;
import com.facebookmini.post.dto.UpdatePostRequest;
import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostVisibility;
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
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostServiceUpdateTest {

    @Mock
    private PostRepository postRepository;
    @Mock
    private PostSupportService postSupportService;
    @Mock
    private PostLikeService postLikeService;
    @Mock
    private PostCommentService postCommentService;
    @Mock
    private RedisTemplate<String, Object> redisTemplate;
    @Mock
    private ValueOperations<String, Object> valueOperations;
    @Mock
    private FriendshipClient friendshipClient;

    private PostService postService;

    @BeforeEach
    void setUp() {
        postService = new PostService(
                postRepository,
                postSupportService,
                postLikeService,
                postCommentService,
                redisTemplate,
                friendshipClient
        );
    }

    @Test
    @DisplayName("updatePost should set isEdited=true and return isEdited=true when content changes")
    void testUpdatePostContentChanges() {
        Post post = new Post();
        post.setId("post-1");
        post.setUserId("user-1");
        post.setContent("Old content");
        post.setVisibility(PostVisibility.PUBLIC);
        post.setMediaUrls(Collections.emptyList());
        post.setEdited(false);

        when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
        when(postRepository.save(any(Post.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(postSupportService.resolveAuthorSummary("user-1"))
                .thenReturn(new AuthorSummary("user-1", "User One", "http://avatar.url"));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        UpdatePostRequest request = new UpdatePostRequest("New updated content", null, null);

        PostResponse response = postService.updatePost("post-1", "user-1", request);

        assertNotNull(response);
        assertTrue(response.isEdited());
        ArgumentCaptor<Post> postCaptor = ArgumentCaptor.forClass(Post.class);
        verify(postRepository).save(postCaptor.capture());
        assertTrue(postCaptor.getValue().isEdited());
        assertEquals("New updated content", postCaptor.getValue().getContent());
        verify(valueOperations).increment("feed:version:user-1");
    }

    @Test
    @DisplayName("updatePost should keep isEdited=false when content, media, and visibility are unchanged")
    void testUpdatePostContentUnchanged() {
        Post post = new Post();
        post.setId("post-1");
        post.setUserId("user-1");
        post.setContent("Same content");
        post.setVisibility(PostVisibility.PUBLIC);
        post.setMediaUrls(Collections.emptyList());
        post.setEdited(false);

        when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
        when(postRepository.save(any(Post.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(postSupportService.resolveAuthorSummary("user-1"))
                .thenReturn(new AuthorSummary("user-1", "User One", "http://avatar.url"));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        UpdatePostRequest request = new UpdatePostRequest("Same content", null, null);

        PostResponse response = postService.updatePost("post-1", "user-1", request);

        assertNotNull(response);
        assertFalse(response.isEdited());
        ArgumentCaptor<Post> postCaptor = ArgumentCaptor.forClass(Post.class);
        verify(postRepository).save(postCaptor.capture());
        assertFalse(postCaptor.getValue().isEdited());
        verify(valueOperations).increment("feed:version:user-1");
    }

    @Test
    @DisplayName("updatePost should defer feed cache eviction until after database commit")
    void testUpdatePostDefersCacheEvictionUntilAfterCommit() {
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            Post post = new Post();
            post.setId("post-1");
            post.setUserId("user-1");
            post.setContent("Old content");
            post.setVisibility(PostVisibility.PUBLIC);
            post.setMediaUrls(Collections.emptyList());

            when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
            when(postRepository.save(any(Post.class))).thenAnswer(invocation -> invocation.getArgument(0));
            when(postSupportService.resolveAuthorSummary("user-1"))
                    .thenReturn(new AuthorSummary("user-1", "User One", "http://avatar.url"));
            when(redisTemplate.opsForValue()).thenReturn(valueOperations);

            UpdatePostRequest request = new UpdatePostRequest("New content", null, null);
            postService.updatePost("post-1", "user-1", request);

            // Invalidation must NOT have happened before transaction commit
            verify(valueOperations, never()).increment(anyString());

            // Simulate database commit triggering afterCommit callback
            for (TransactionSynchronization sync : TransactionSynchronizationManager.getSynchronizations()) {
                sync.afterCommit();
            }

            // Invalidation MUST be executed after commit
            verify(valueOperations, times(1)).increment("feed:version:user-1");
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
            TransactionSynchronizationManager.setActualTransactionActive(false);
        }
    }

    @Test
    @DisplayName("getPostById should return enriched post using batch methods")
    void testGetPostById_success() {
        Post post = new Post();
        post.setId("post-1");
        post.setUserId("author-1");
        post.setContent("Hello post");
        post.setVisibility(PostVisibility.PUBLIC);

        AuthorSummary author = new AuthorSummary("author-1", "Author", "http://avatar.png");

        when(postRepository.findById("post-1")).thenReturn(Optional.of(post));
        when(postSupportService.resolveAuthorMap(Set.of("author-1"))).thenReturn(Map.of("author-1", author));
        when(postLikeService.getLikesCounts(List.of("post-1"))).thenReturn(Map.of("post-1", 10L));
        when(postCommentService.getCommentsCounts(List.of("post-1"))).thenReturn(Map.of("post-1", 3L));
        when(postLikeService.getLikedPostIds("viewer-1", List.of("post-1"))).thenReturn(Set.of("post-1"));

        PostResponse response = postService.getPostById("post-1", "viewer-1");

        assertNotNull(response);
        assertEquals("post-1", response.id());
        assertEquals("Hello post", response.content());
        assertEquals(10L, response.likesCount());
        assertEquals(3L, response.commentsCount());
        assertTrue(response.isLikedByMe());
        verify(postSupportService).validatePostVisibility(post, "viewer-1");
    }

    @Test
    @DisplayName("getPostById should throw POST_NOT_FOUND when post does not exist")
    void testGetPostById_notFound() {
        when(postRepository.findById("post-missing")).thenReturn(Optional.empty());

        com.facebookmini.common.exception.BusinessException ex = assertThrows(
                com.facebookmini.common.exception.BusinessException.class,
                () -> postService.getPostById("post-missing", "viewer-1")
        );
        assertEquals(com.facebookmini.common.exception.ErrorCode.POST_NOT_FOUND, ex.getErrorCode());
    }
}
