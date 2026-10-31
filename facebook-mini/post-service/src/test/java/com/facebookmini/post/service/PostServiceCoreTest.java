package com.facebookmini.post.service;

import com.facebookmini.common.dto.CursorPagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.post.client.FriendshipClient;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.dto.CreatePostRequest;
import com.facebookmini.post.dto.PostResponse;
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

import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostServiceCoreTest {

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
    @DisplayName("createPost() should save post, create search outbox event, and evict feed cache")
    void testCreatePost_success() {
        String userId = "usr-1";
        CreatePostRequest request = new CreatePostRequest("Hello world!", PostVisibility.PUBLIC, List.of("http://img.png"));

        AuthorSummary author = new AuthorSummary(userId, "John Doe", "http://avatar.png");
        when(postSupportService.resolveAuthorSummary(userId)).thenReturn(author);
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        Post savedPost = new Post();
        savedPost.setId("post-100");
        savedPost.setUserId(userId);
        savedPost.setContent("Hello world!");
        savedPost.setVisibility(PostVisibility.PUBLIC);
        savedPost.setMediaUrls(List.of("http://img.png"));
        savedPost.setCreatedAt(Instant.now());
        when(postRepository.save(any(Post.class))).thenReturn(savedPost);

        PostResponse response = postService.createPost(userId, request);

        assertNotNull(response);
        assertEquals("post-100", response.id());
        assertEquals("Hello world!", response.content());
        assertEquals("PUBLIC", response.visibility());
        verify(postRepository).save(any(Post.class));
        verify(postSupportService).saveOutboxEvent(eq("post-100"), eq(OutboxEventType.POST_SEARCH), any());
        verify(valueOperations).increment("feed:version:" + userId);
    }

    @Test
    @DisplayName("createPost() should throw POST_CONTENT_EMPTY when content and mediaUrls are empty")
    void testCreatePost_emptyContent() {
        CreatePostRequest request = new CreatePostRequest("", PostVisibility.PUBLIC, Collections.emptyList());

        BusinessException ex = assertThrows(BusinessException.class,
                () -> postService.createPost("usr-1", request));

        assertEquals(ErrorCode.POST_CONTENT_EMPTY, ex.getErrorCode());
        verify(postRepository, never()).save(any());
    }

    @Test
    @DisplayName("getNewsFeed() should return cached response on Cache Hit")
    void testGetNewsFeed_cacheHit() {
        String userId = "usr-1";
        Post post = new Post();
        post.setId("p-1");
        post.setUserId(userId);
        post.setContent("Cached content");
        post.setVisibility(PostVisibility.PUBLIC);
        post.setCreatedAt(Instant.now());
        PostResponse cachedPost = PostResponse.from(post, new AuthorSummary(userId, "John", "http://avatar.png"));
        CursorPagedResponse<PostResponse> cachedResponse = CursorPagedResponse.of(List.of(cachedPost), null, false, 10);

        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(anyString())).thenReturn(cachedResponse);

        CursorPagedResponse<PostResponse> result = postService.getNewsFeed(userId, null, 10);

        assertNotNull(result);
        assertEquals(1, result.content().size());
        assertEquals("Cached content", result.content().getFirst().content());
        verify(postRepository, never()).getNewsFeedFirstPage(anyString(), anyInt());
    }

    @Test
    @DisplayName("getNewsFeed() should query DB and populate Redis on Cache Miss")
    void testGetNewsFeed_cacheMiss() {
        String userId = "usr-1";
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(anyString())).thenReturn(null);

        Post post = new Post();
        post.setId("post-1");
        post.setUserId("author-1");
        post.setContent("DB content");
        post.setVisibility(PostVisibility.PUBLIC);
        post.setCreatedAt(Instant.now());

        when(postRepository.getNewsFeedFirstPage(eq(userId), eq(11))).thenReturn(List.of(post));
        when(postSupportService.resolveAuthorMap(Set.of("author-1")))
                .thenReturn(Map.of("author-1", new AuthorSummary("author-1", "Author", "http://avatar.png")));
        when(postLikeService.getLikesCounts(List.of("post-1"))).thenReturn(Map.of("post-1", 3L));
        when(postCommentService.getCommentsCounts(List.of("post-1"))).thenReturn(Map.of("post-1", 1L));
        when(postLikeService.getLikedPostIds(eq(userId), eq(List.of("post-1")))).thenReturn(Set.of());

        CursorPagedResponse<PostResponse> result = postService.getNewsFeed(userId, null, 10);

        assertNotNull(result);
        assertEquals(1, result.content().size());
        assertEquals("DB content", result.content().getFirst().content());
        assertFalse(result.hasMore());
        verify(valueOperations).set(anyString(), any(CursorPagedResponse.class), any());
    }

    @Test
    @DisplayName("deletePost() should throw FORBIDDEN when caller is not post owner")
    void testDeletePost_forbidden() {
        Post post = new Post();
        post.setId("p-1");
        post.setUserId("owner-id");

        when(postRepository.findById("p-1")).thenReturn(Optional.of(post));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> postService.deletePost("p-1", "stranger-id"));

        assertEquals(ErrorCode.FORBIDDEN, ex.getErrorCode());
        verify(postRepository, never()).softDelete(anyString(), anyString());
    }
}
