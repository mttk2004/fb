package com.facebookmini.post.kafka;


import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.event.FriendshipAction;
import com.facebookmini.common.event.FriendshipChangedEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class FriendshipEventConsumer {
    private final JdbcTemplate jdbcTemplate;
    private final RedisTemplate<String, Object> redisTemplate;

    private static final String FEED_VERSION_PREFIX = RedisCacheConstants.FEED_VERSION_PREFIX;

    @KafkaListener(topics = KafkaTopicConstants.FRIENDSHIP_CHANGED, groupId = "post-service-group")
    public void consumeFriendshipChangedEvent(FriendshipChangedEvent event) {
        if (FriendshipAction.FRIENDED.equals(event.action())) {
            String sql = """
                        INSERT INTO friend_connections_cache (user_id, friend_id, created_at)
                        VALUES (?, ?, NOW()) ON CONFLICT DO NOTHING
                    """;
            jdbcTemplate.update(sql, event.user1Id(), event.user2Id());
            jdbcTemplate.update(sql, event.user2Id(), event.user1Id());
            evictUserFeedCache(event.user1Id());
            evictUserFeedCache(event.user2Id());
        } else if (FriendshipAction.UNFRIENDED.equals(event.action()) || FriendshipAction.BLOCKED.equals(event.action())) {
            String sql = """
                        DELETE FROM friend_connections_cache WHERE (user_id = ? AND friend_id = ?)
                        OR (user_id = ? AND friend_id = ?)
                    """;
            jdbcTemplate.update(sql, event.user1Id(), event.user2Id(), event.user2Id(), event.user1Id());
            evictUserFeedCache(event.user1Id());
            evictUserFeedCache(event.user2Id());
        }
    }

    private void evictUserFeedCache(String userId) {
        if (userId != null && !userId.isBlank()) {
            redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + userId);
        }
    }
}
