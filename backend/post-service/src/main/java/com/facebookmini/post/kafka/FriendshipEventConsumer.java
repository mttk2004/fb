package com.facebookmini.post.kafka;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.event.FriendshipAction;
import com.facebookmini.common.event.FriendshipChangedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class FriendshipEventConsumer {
    private final JdbcTemplate jdbcTemplate;
    private final RedisTemplate<String, Object> redisTemplate;

    private static final String FEED_VERSION_PREFIX = RedisCacheConstants.FEED_VERSION_PREFIX;

    @KafkaListener(topics = KafkaTopicConstants.FRIENDSHIP_CHANGED, groupId = "post-service-group")
    public void consumeFriendshipChangedEvent(FriendshipChangedEvent event) {
        if (event == null || event.action() == null) {
            return;
        }

        if (FriendshipAction.FRIENDED.equals(event.action())) {
            String sql = """
                        INSERT INTO friend_connections_cache (user_id, friend_id, created_at)
                        VALUES (?, ?, NOW()) ON CONFLICT DO NOTHING
                    """;
            jdbcTemplate.update(sql, event.user1Id(), event.user2Id());
            jdbcTemplate.update(sql, event.user2Id(), event.user1Id());
            evictUserFeedCache(event.user1Id());
            evictUserFeedCache(event.user2Id());
        } else if (FriendshipAction.UNFRIENDED.equals(event.action())) {
            String sql = """
                        DELETE FROM friend_connections_cache WHERE (user_id = ? AND friend_id = ?)
                        OR (user_id = ? AND friend_id = ?)
                    """;
            jdbcTemplate.update(sql, event.user1Id(), event.user2Id(), event.user2Id(), event.user1Id());
            evictUserFeedCache(event.user1Id());
            evictUserFeedCache(event.user2Id());
        } else if (FriendshipAction.BLOCKED.equals(event.action())) {
            // 1. Xóa quan hệ bạn bè nếu đang là bạn bè
            String deleteFriendSql = """
                        DELETE FROM friend_connections_cache WHERE (user_id = ? AND friend_id = ?)
                        OR (user_id = ? AND friend_id = ?)
                    """;
            jdbcTemplate.update(deleteFriendSql, event.user1Id(), event.user2Id(), event.user2Id(), event.user1Id());

            // 2. Lưu quan hệ chặn vào blocked_connections_cache (user1Id chặn user2Id)
            String insertBlockSql = """
                        INSERT INTO blocked_connections_cache (user_id, blocked_user_id, created_at)
                        VALUES (?, ?, NOW()) ON CONFLICT DO NOTHING
                    """;
            jdbcTemplate.update(insertBlockSql, event.user1Id(), event.user2Id());

            evictUserFeedCache(event.user1Id());
            evictUserFeedCache(event.user2Id());
            log.info("Đã cập nhật quan hệ chặn giữa {} và {} vào blocked_connections_cache", event.user1Id(), event.user2Id());
        } else if (FriendshipAction.UNBLOCKED.equals(event.action())) {
            // Xóa quan hệ chặn khỏi blocked_connections_cache
            String deleteBlockSql = """
                        DELETE FROM blocked_connections_cache WHERE user_id = ? AND blocked_user_id = ?
                    """;
            jdbcTemplate.update(deleteBlockSql, event.user1Id(), event.user2Id());

            evictUserFeedCache(event.user1Id());
            evictUserFeedCache(event.user2Id());
            log.info("Đã xóa quan hệ chặn giữa {} và {} khỏi blocked_connections_cache", event.user1Id(), event.user2Id());
        }
    }

    private void evictUserFeedCache(String userId) {
        if (userId != null && !userId.isBlank()) {
            redisTemplate.opsForValue().increment(FEED_VERSION_PREFIX + userId);
        }
    }
}
