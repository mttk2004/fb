package com.facebookmini.post.kafka;

import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.event.FriendshipAction;
import com.facebookmini.common.event.FriendshipChangedEvent;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FriendshipEventConsumerTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    @Mock
    private RedisTemplate<String, Object> redisTemplate;

    @Mock
    private ValueOperations<String, Object> valueOperations;

    @InjectMocks
    private FriendshipEventConsumer consumer;

    @Test
    @DisplayName("consumeFriendshipChangedEvent on FRIENDED inserts both directions and evicts feed cache")
    void testFriended() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        FriendshipChangedEvent event = new FriendshipChangedEvent("user-1", "user-2", FriendshipAction.FRIENDED);
        consumer.consumeFriendshipChangedEvent(event);

        verify(jdbcTemplate, times(2)).update(anyString(), anyString(), anyString());
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "user-1");
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "user-2");
    }

    @Test
    @DisplayName("consumeFriendshipChangedEvent on UNFRIENDED deletes friendship and evicts feed cache")
    void testUnfriended() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        FriendshipChangedEvent event = new FriendshipChangedEvent("user-1", "user-2", FriendshipAction.UNFRIENDED);
        consumer.consumeFriendshipChangedEvent(event);

        verify(jdbcTemplate).update(contains("DELETE FROM friend_connections_cache"), eq("user-1"), eq("user-2"), eq("user-2"), eq("user-1"));
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "user-1");
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "user-2");
    }

    @Test
    @DisplayName("consumeFriendshipChangedEvent on BLOCKED deletes friend connection, inserts blocked connection, and evicts cache")
    void testBlocked() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        FriendshipChangedEvent event = new FriendshipChangedEvent("user-1", "user-2", FriendshipAction.BLOCKED);
        consumer.consumeFriendshipChangedEvent(event);

        verify(jdbcTemplate).update(contains("DELETE FROM friend_connections_cache"), eq("user-1"), eq("user-2"), eq("user-2"), eq("user-1"));
        verify(jdbcTemplate).update(contains("INSERT INTO blocked_connections_cache"), eq("user-1"), eq("user-2"));
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "user-1");
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "user-2");
    }

    @Test
    @DisplayName("consumeFriendshipChangedEvent on UNBLOCKED deletes blocked connection and evicts cache")
    void testUnblocked() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        FriendshipChangedEvent event = new FriendshipChangedEvent("user-1", "user-2", FriendshipAction.UNBLOCKED);
        consumer.consumeFriendshipChangedEvent(event);

        verify(jdbcTemplate).update(contains("DELETE FROM blocked_connections_cache"), eq("user-1"), eq("user-2"));
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "user-1");
        verify(valueOperations).increment(RedisCacheConstants.FEED_VERSION_PREFIX + "user-2");
    }

    @Test
    @DisplayName("consumeFriendshipChangedEvent with null event or action does nothing")
    void testNullEvent() {
        consumer.consumeFriendshipChangedEvent(null);
        consumer.consumeFriendshipChangedEvent(new FriendshipChangedEvent("user-1", "user-2", null));

        verifyNoInteractions(jdbcTemplate);
        verifyNoInteractions(redisTemplate);
    }
}
