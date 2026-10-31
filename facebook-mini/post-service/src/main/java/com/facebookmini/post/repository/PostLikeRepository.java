package com.facebookmini.post.repository;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.*;

@Repository
@RequiredArgsConstructor
public class PostLikeRepository {
    private final NamedParameterJdbcTemplate namedJdbcTemplate;

    public boolean like(String postId, String userId) {
        String sql = "INSERT INTO post_likes (post_id, user_id, created_at) " +
                     "VALUES (:postId, :userId, CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING";
        int affected = namedJdbcTemplate.update(sql, Map.of("postId", postId, "userId", userId));
        return affected > 0;
    }

    public boolean unlike(String postId, String userId) {
        String sql = "DELETE FROM post_likes WHERE post_id = :postId AND user_id = :userId";
        int affected = namedJdbcTemplate.update(sql, Map.of("postId", postId, "userId", userId));
        return affected > 0;
    }

    public int deleteAllByPostId(String postId) {
        String sql = "DELETE FROM post_likes WHERE post_id = :postId";
        return namedJdbcTemplate.update(sql, Map.of("postId", postId));
    }

    public long count(String postId) {
        String sql = "SELECT COUNT(*) FROM post_likes WHERE post_id = :postId";
        Long count = namedJdbcTemplate.queryForObject(sql, Map.of("postId", postId), Long.class);
        return count != null ? count : 0;
    }

    public Map<String, Long> countBatch(Collection<String> postIds) {
        if (postIds == null || postIds.isEmpty()) {
            return Collections.emptyMap();
        }
        String sql = "SELECT post_id, COUNT(*) as cnt FROM post_likes WHERE post_id IN (:postIds) GROUP BY post_id";

        Map<String, Long> map = new HashMap<>();
        namedJdbcTemplate.query(sql, Map.of("postIds", postIds), rs -> {
            map.put(rs.getString("post_id"), rs.getLong("cnt"));
        });
        return map;
    }

    public boolean isLikedByUser(String postId, String userId) {
        if (postId == null || userId == null) {
            return false;
        }
        String sql = "SELECT EXISTS(SELECT 1 FROM post_likes WHERE post_id = :postId AND user_id = :userId)";
        Boolean exists = namedJdbcTemplate.queryForObject(sql, Map.of("postId", postId, "userId", userId), Boolean.class);
        return Boolean.TRUE.equals(exists);
    }

    public Set<String> findLikedPostIds(String userId, Collection<String> postIds) {
        if (userId == null || postIds == null || postIds.isEmpty()) {
            return Collections.emptySet();
        }
        String sql = "SELECT post_id FROM post_likes WHERE user_id = :userId AND post_id IN (:postIds)";
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("postIds", postIds);

        List<String> list = namedJdbcTemplate.query(sql, params, (rs, rowNum) -> rs.getString("post_id"));
        return new HashSet<>(list);
    }

    public List<String> findLikedUserIds(String postId, int limit, long offset) {
        String sql = "SELECT user_id FROM post_likes WHERE post_id = :postId ORDER BY created_at DESC LIMIT :limit OFFSET :offset";
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("postId", postId)
                .addValue("limit", limit)
                .addValue("offset", offset);

        return namedJdbcTemplate.query(sql, params, (rs, rowNum) -> rs.getString("user_id"));
    }
}
