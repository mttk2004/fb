package com.facebookmini.post.service;

import com.facebookmini.post.client.FriendshipClient;
import com.facebookmini.post.dto.TrendingHashtagResponse;
import com.facebookmini.post.repository.PostRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostServiceTrendingHashtagsTest {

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
    void getTrendingHashtags_returnsCachedValueOnCacheHit() {
        List<TrendingHashtagResponse> cached = List.of(
                new TrendingHashtagResponse("#Java", 5L),
                new TrendingHashtagResponse("#SpringBoot", 3L)
        );
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("posts:trending_hashtags:limit:6")).thenReturn(cached);

        List<TrendingHashtagResponse> result = postService.getTrendingHashtags(6);

        assertEquals(2, result.size());
        assertEquals("#Java", result.get(0).tag());
        assertEquals(5L, result.get(0).count());
        verify(postRepository, never()).findRecentPublicPostContentsWithHashtags(anyInt());
    }

    @Test
    void getTrendingHashtags_aggregatesUnicodeTagsDeduplicatingPerPostAndCachesResult() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("posts:trending_hashtags:limit:3")).thenReturn(null);
        when(postRepository.findRecentPublicPostContentsWithHashtags(500)).thenReturn(List.of(
                "Học #Java và #java cùng #SpringBoot hôm nay!",
                "Triển khai #SpringBoot với #Microservices và #LậpTrình",
                "Đam mê #SPRINGBOOT và #Java!"
        ));

        List<TrendingHashtagResponse> result = postService.getTrendingHashtags(3);

        assertEquals(3, result.size());
        assertEquals("#SpringBoot", result.get(0).tag());
        assertEquals(3L, result.get(0).count());
        // #Java và #java trong cùng 1 bài chỉ tính 1 lần -> tổng 2 bài
        assertEquals("#Java", result.get(1).tag());
        assertEquals(2L, result.get(1).count());
        verify(valueOperations).set(eq("posts:trending_hashtags:limit:3"), eq(result), eq(Duration.ofMinutes(5)));
    }

    @Test
    void getTrendingHashtags_handlesRedisFailureGracefully() {
        when(redisTemplate.opsForValue()).thenThrow(new RuntimeException("Redis down"));
        when(postRepository.findRecentPublicPostContentsWithHashtags(500)).thenReturn(List.of(
                "Hello #ReactJS #TypeScript"
        ));

        List<TrendingHashtagResponse> result = postService.getTrendingHashtags(6);

        assertEquals(2, result.size());
    }
}
