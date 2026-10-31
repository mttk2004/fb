package com.facebookmini.post.repository;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.*;

@Repository
@RequiredArgsConstructor
public class CommentLikeRepository {
    private final NamedParameterJdbcTemplate namedJdbcTemplate;

    public boolean like(String commentId, String userId) {
        String sql = "INSERT INTO comment_likes (comment_id, user_id, created_at) " +
                     "VALUES (:commentId, :userId, CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING";
        int affected = namedJdbcTemplate.update(sql, Map.of("commentId", commentId, "userId", userId));
        return affected > 0;
    }

    public boolean unlike(String commentId, String userId) {
        String sql = "DELETE FROM comment_likes WHERE comment_id = :commentId AND user_id = :userId";
        int affected = namedJdbcTemplate.update(sql, Map.of("commentId", commentId, "userId", userId));
        return affected > 0;
    }

    public int deleteAllByCommentId(String commentId) {
        String sql = "DELETE FROM comment_likes WHERE comment_id = :commentId";
        return namedJdbcTemplate.update(sql, Map.of("commentId", commentId));
    }

    public int deleteAllByCommentIds(Collection<String> commentIds) {
        if (commentIds == null || commentIds.isEmpty()) {
            return 0;
        }
        String sql = "DELETE FROM comment_likes WHERE comment_id IN (:commentIds)";
        return namedJdbcTemplate.update(sql, Map.of("commentIds", commentIds));
    }

    public long count(String commentId) {
        String sql = "SELECT COUNT(*) FROM comment_likes WHERE comment_id = :commentId";
        Long count = namedJdbcTemplate.queryForObject(sql, Map.of("commentId", commentId), Long.class);
        return count != null ? count : 0;
    }

    public Map<String, Long> countBatch(Collection<String> commentIds) {
        if (commentIds == null || commentIds.isEmpty()) {
            return Collections.emptyMap();
        }
        String sql = "SELECT comment_id, COUNT(*) as cnt FROM comment_likes WHERE comment_id IN (:commentIds) GROUP BY comment_id";

        Map<String, Long> map = new HashMap<>();
        namedJdbcTemplate.query(sql, Map.of("commentIds", commentIds), rs -> {
            map.put(rs.getString("comment_id"), rs.getLong("cnt"));
        });
        return map;
    }

    public boolean isLikedByUser(String commentId, String userId) {
        if (commentId == null || userId == null) {
            return false;
        }
        String sql = "SELECT EXISTS(SELECT 1 FROM comment_likes WHERE comment_id = :commentId AND user_id = :userId)";
        Boolean exists = namedJdbcTemplate.queryForObject(sql, Map.of("commentId", commentId, "userId", userId), Boolean.class);
        return Boolean.TRUE.equals(exists);
    }

    public Set<String> findLikedCommentIds(String userId, Collection<String> commentIds) {
        if (userId == null || commentIds == null || commentIds.isEmpty()) {
            return Collections.emptySet();
        }
        String sql = "SELECT comment_id FROM comment_likes WHERE user_id = :userId AND comment_id IN (:commentIds)";
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("commentIds", commentIds);

        List<String> list = namedJdbcTemplate.query(sql, params, (rs, rowNum) -> rs.getString("comment_id"));
        return new HashSet<>(list);
    }

    public List<String> findLikedUserIds(String commentId, int limit, long offset) {
        String sql = "SELECT user_id FROM comment_likes WHERE comment_id = :commentId ORDER BY created_at DESC LIMIT :limit OFFSET :offset";
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("commentId", commentId)
                .addValue("limit", limit)
                .addValue("offset", offset);

        return namedJdbcTemplate.query(sql, params, (rs, rowNum) -> rs.getString("user_id"));
    }
}
