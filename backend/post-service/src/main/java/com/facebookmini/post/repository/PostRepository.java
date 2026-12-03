package com.facebookmini.post.repository;


import com.facebookmini.post.entity.Post;
import com.facebookmini.post.entity.PostVisibility;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface PostRepository extends JpaRepository<Post, String> {
    // Xóa, ghi giờ, ghi người xóa!
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
        UPDATE Post p
        SET p.deleted = true, p.deletedAt = CURRENT_TIMESTAMP, p.deletedBy = :userId
        WHERE p.id = :postId AND p.deleted = false
    """)
    void softDelete(
            @Param("postId") String postId, @Param("userId") String userId
    );

    @Query(
            value = """
        SELECT p.* FROM posts p
        LEFT JOIN friend_connections_cache fc
            ON p.user_id = fc.friend_id AND fc.user_id = :userId
        WHERE p.deleted = false
        AND (
            p.user_id = :userId
            OR p.visibility = 'PUBLIC'
            OR (fc.friend_id IS NOT NULL AND p.visibility = 'FRIENDS_ONLY')
        )
        AND NOT EXISTS (
            SELECT 1 FROM blocked_connections_cache bc
            WHERE (bc.user_id = :userId AND bc.blocked_user_id = p.user_id)
               OR (bc.user_id = p.user_id AND bc.blocked_user_id = :userId)
        )
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT :limit
    """,
            nativeQuery = true)
    List<Post> getNewsFeedFirstPage(@Param("userId") String userId, @Param("limit") int limit);

    @Query(
            value = """
        SELECT p.* FROM posts p
        LEFT JOIN friend_connections_cache fc
            ON p.user_id = fc.friend_id AND fc.user_id = :userId
        WHERE p.deleted = false
        AND (
            p.user_id = :userId
            OR p.visibility = 'PUBLIC'
            OR (fc.friend_id IS NOT NULL AND p.visibility = 'FRIENDS_ONLY')
        )
        AND (
            p.created_at < :lastCreatedAt
            OR (p.created_at = :lastCreatedAt AND p.id < :lastId)
        )
        AND NOT EXISTS (
            SELECT 1 FROM blocked_connections_cache bc
            WHERE (bc.user_id = :userId AND bc.blocked_user_id = p.user_id)
               OR (bc.user_id = p.user_id AND bc.blocked_user_id = :userId)
        )
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT :limit
    """,
            nativeQuery = true)
    List<Post> getNewsFeedNextPage(
            @Param("userId") String userId,
            @Param("lastCreatedAt") Instant lastCreatedAt,
            @Param("lastId") String lastId,
            @Param("limit") int limit
    );

    @Query(value = "SELECT EXISTS(SELECT 1 FROM friend_connections_cache WHERE user_id = :userId AND friend_id = :friendId)", nativeQuery = true)
    boolean areFriends(@Param("userId") String userId, @Param("friendId") String friendId);

    @Query(value = "SELECT friend_id FROM friend_connections_cache WHERE user_id = :userId", nativeQuery = true)
    List<String> findFriendIds(@Param("userId") String userId);

    Page<Post> findByUserIdAndVisibilityOrderByCreatedAtDesc(String userId, PostVisibility visibility, Pageable pageable);

    @Query(
            value = """
        SELECT p.* FROM posts p
        LEFT JOIN friend_connections_cache fc
            ON p.user_id = fc.friend_id AND fc.user_id = CAST(:viewerId AS VARCHAR)
        WHERE p.user_id = :authorId
          AND p.deleted = false
          AND (
              (CAST(:viewerId AS VARCHAR) IS NOT NULL AND CAST(:viewerId AS VARCHAR) = :authorId)
              OR p.visibility = 'PUBLIC'
              OR (fc.friend_id IS NOT NULL AND p.visibility = 'FRIENDS_ONLY')
          )
        ORDER BY p.created_at DESC
    """,
            countQuery = """
        SELECT count(*) FROM posts p
        LEFT JOIN friend_connections_cache fc
            ON p.user_id = fc.friend_id AND fc.user_id = CAST(:viewerId AS VARCHAR)
        WHERE p.user_id = :authorId
          AND p.deleted = false
          AND (
              (CAST(:viewerId AS VARCHAR) IS NOT NULL AND CAST(:viewerId AS VARCHAR) = :authorId)
              OR p.visibility = 'PUBLIC'
              OR (fc.friend_id IS NOT NULL AND p.visibility = 'FRIENDS_ONLY')
          )
    """,
            nativeQuery = true)
    Page<Post> getUserPosts(
            @Param("authorId") String authorId,
            @Param("viewerId") String viewerId,
            Pageable pageable
    );

    @Query(
            value = """
        SELECT p.content FROM posts p
        WHERE p.deleted = false
          AND p.visibility = 'PUBLIC'
          AND p.content LIKE '%#%'
        ORDER BY p.created_at DESC
        LIMIT :limit
    """,
            nativeQuery = true)
    List<String> findRecentPublicPostContentsWithHashtags(@Param("limit") int limit);
}
