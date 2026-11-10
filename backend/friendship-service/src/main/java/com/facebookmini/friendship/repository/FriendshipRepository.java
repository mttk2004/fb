package com.facebookmini.friendship.repository;


import com.facebookmini.friendship.dto.FriendProfileResponse;
import com.facebookmini.friendship.dto.FriendSuggestionProjection;
import com.facebookmini.friendship.entity.Friendship;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FriendshipRepository extends JpaRepository<Friendship, String> {
    @Query("""
        SELECT f FROM Friendship f WHERE
        (f.requesterId = :user1 AND f.receiverId = :user2) OR
        (f.receiverId = :user1 AND f.requesterId = :user2)
    """)
    Optional<Friendship> findFriendshipBetween(
            @Param("user1") String user1,
            @Param("user2") String user2
    );

    @Query(value = """
        SELECT new com.facebookmini.friendship.dto.FriendProfileResponse(
            CASE WHEN f.requesterId = :userId THEN f.receiverId ELSE f.requesterId END,
            c.username,
            COALESCE(c.displayName, 'Người dùng'),
            c.avatarUrl,
            COALESCE(c.isVerified, false)
        )
        FROM Friendship f
        LEFT JOIN UserProfileCache c ON c.userId = CASE
            WHEN f.requesterId = :userId THEN f.receiverId
            ELSE f.requesterId
        END
        WHERE (f.requesterId = :userId OR f.receiverId = :userId)
        AND f.status = 'ACCEPTED'
        AND (
            :q IS NULL OR :q = ''
            OR LOWER(c.displayName) LIKE LOWER(CONCAT('%', :q, '%'))
            OR LOWER(c.username) LIKE LOWER(CONCAT('%', :q, '%'))
        )
    """, countQuery = """
        SELECT COUNT(f) FROM Friendship f
        LEFT JOIN UserProfileCache c ON c.userId = CASE
            WHEN f.requesterId = :userId THEN f.receiverId
            ELSE f.requesterId
        END
        WHERE (f.requesterId = :userId OR f.receiverId = :userId)
        AND f.status = 'ACCEPTED'
        AND (
            :q IS NULL OR :q = ''
            OR LOWER(c.displayName) LIKE LOWER(CONCAT('%', :q, '%'))
            OR LOWER(c.username) LIKE LOWER(CONCAT('%', :q, '%'))
        )
    """)
    Page<FriendProfileResponse> getFriendProfiles(
            @Param("userId") String userId,
            @Param("q") String q,
            Pageable pageable
    );

    @Query("""
        SELECT COUNT(f) FROM Friendship f
        WHERE (f.requesterId = :userId OR f.receiverId = :userId)
        AND f.status = 'ACCEPTED'
    """)
    long countFriends(@Param("userId") String userId);

    @Query(value = """
        SELECT new com.facebookmini.friendship.dto.FriendProfileResponse(
            f.requesterId,
            c.username,
            COALESCE(c.displayName, 'Người dùng'),
            c.avatarUrl,
            COALESCE(c.isVerified, false)
        )
        FROM Friendship f
        LEFT JOIN UserProfileCache c ON c.userId = f.requesterId
        WHERE f.receiverId = :userId
        AND f.status = 'PENDING'
    """, countQuery = """
        SELECT COUNT(f) FROM Friendship f
        WHERE f.receiverId = :userId
        AND f.status = 'PENDING'
    """)
    Page<FriendProfileResponse> getProfilesWithPendingRequest(@Param("userId") String userId, Pageable pageable);

    @Query("""
        SELECT COUNT(f) FROM Friendship f
        WHERE f.receiverId = :userId
        AND f.status = 'PENDING'
    """)
    long countPendingFriendRequests(@Param("userId") String userId);

    @Query(value = """
        SELECT new com.facebookmini.friendship.dto.FriendProfileResponse(
            f.receiverId,
            c.username,
            COALESCE(c.displayName, 'Người dùng'),
            c.avatarUrl,
            COALESCE(c.isVerified, false)
        )
        FROM Friendship f
        LEFT JOIN UserProfileCache c ON c.userId = f.receiverId
        WHERE f.requesterId = :userId
        AND f.status = 'PENDING'
    """, countQuery = """
        SELECT COUNT(f) FROM Friendship f
        WHERE f.requesterId = :userId
        AND f.status = 'PENDING'
    """)
    Page<FriendProfileResponse> getProfilesWithSentRequest(@Param("userId") String userId, Pageable pageable);

    @Query(value = """
        SELECT new com.facebookmini.friendship.dto.FriendProfileResponse(
            CASE WHEN f.requesterId = :userId THEN f.receiverId ELSE f.requesterId END,
            c.username,
            COALESCE(c.displayName, 'Người dùng'),
            c.avatarUrl,
            COALESCE(c.isVerified, false)
        )
        FROM Friendship f
        LEFT JOIN UserProfileCache c ON c.userId = (CASE WHEN f.requesterId = :userId THEN f.receiverId ELSE f.requesterId END)
        WHERE (f.status = 'BLOCKED' AND f.requesterId = :userId)
           OR (f.status = 'BLOCKED_MUTUAL' AND (f.requesterId = :userId OR f.receiverId = :userId))
    """, countQuery = """
        SELECT COUNT(f) FROM Friendship f
        WHERE (f.status = 'BLOCKED' AND f.requesterId = :userId)
           OR (f.status = 'BLOCKED_MUTUAL' AND (f.requesterId = :userId OR f.receiverId = :userId))
    """)
    Page<FriendProfileResponse> getBlockedProfiles(@Param("userId") String userId, Pageable pageable);

    @Query(value = """
        SELECT new com.facebookmini.friendship.dto.FriendProfileResponse(
            CASE WHEN f1.requesterId = :user1 THEN f1.receiverId ELSE f1.requesterId END,
            c.username,
            COALESCE(c.displayName, 'Người dùng'),
            c.avatarUrl,
            COALESCE(c.isVerified, false)
        )
        FROM Friendship f1
        JOIN Friendship f2 ON (
            (CASE WHEN f1.requesterId = :user1 THEN f1.receiverId ELSE f1.requesterId END) =
            (CASE WHEN f2.requesterId = :user2 THEN f2.receiverId ELSE f2.requesterId END)
        )
        LEFT JOIN UserProfileCache c ON c.userId = CASE
            WHEN f1.requesterId = :user1 THEN f1.receiverId
            ELSE f1.requesterId
        END
        WHERE (f1.requesterId = :user1 OR f1.receiverId = :user1)
        AND f1.status = 'ACCEPTED'
        AND (f2.requesterId = :user2 OR f2.receiverId = :user2)
        AND f2.status = 'ACCEPTED'
        AND (CASE WHEN f1.requesterId = :user1 THEN f1.receiverId ELSE f1.requesterId END) NOT IN (:user1, :user2)
    """, countQuery = """
        SELECT COUNT(f1)
        FROM Friendship f1
        JOIN Friendship f2 ON (
            (CASE WHEN f1.requesterId = :user1 THEN f1.receiverId ELSE f1.requesterId END) =
            (CASE WHEN f2.requesterId = :user2 THEN f2.receiverId ELSE f2.requesterId END)
        )
        WHERE (f1.requesterId = :user1 OR f1.receiverId = :user1)
        AND f1.status = 'ACCEPTED'
        AND (f2.requesterId = :user2 OR f2.receiverId = :user2)
        AND f2.status = 'ACCEPTED'
        AND (CASE WHEN f1.requesterId = :user1 THEN f1.receiverId ELSE f1.requesterId END) NOT IN (:user1, :user2)
    """)
    Page<FriendProfileResponse> getMutualFriendProfiles(
            @Param("user1") String user1,
            @Param("user2") String user2,
            Pageable pageable
    );

    @Query("""
        SELECT COUNT(f1)
        FROM Friendship f1
        JOIN Friendship f2 ON (
            (CASE WHEN f1.requesterId = :user1 THEN f1.receiverId ELSE f1.requesterId END) =
            (CASE WHEN f2.requesterId = :user2 THEN f2.receiverId ELSE f2.requesterId END)
        )
        WHERE (f1.requesterId = :user1 OR f1.receiverId = :user1)
        AND f1.status = 'ACCEPTED'
        AND (f2.requesterId = :user2 OR f2.receiverId = :user2)
        AND f2.status = 'ACCEPTED'
        AND (CASE WHEN f1.requesterId = :user1 THEN f1.receiverId ELSE f1.requesterId END) NOT IN (:user1, :user2)
    """)
    long countMutualFriends(@Param("user1") String user1, @Param("user2") String user2);

    @Query("""
        SELECT CASE WHEN f.requesterId = :userId THEN f.receiverId ELSE f.requesterId END
        FROM Friendship f
        WHERE (f.requesterId = :userId OR f.receiverId = :userId)
        AND f.status IN ('BLOCKED', 'BLOCKED_MUTUAL')
    """)
    List<String> getBlockedUserIds(@Param("userId") String userId);

    @Query(value = """
        WITH user_friends AS (
            SELECT CASE WHEN requester_id = :userId THEN receiver_id ELSE requester_id END AS friend_id
            FROM friendships
            WHERE (requester_id = :userId OR receiver_id = :userId)
              AND status = 'ACCEPTED'
              AND deleted = false
        ),
        existing_relations AS (
            SELECT CASE WHEN requester_id = :userId THEN receiver_id ELSE requester_id END AS related_id
            FROM friendships
            WHERE (requester_id = :userId OR receiver_id = :userId)
              AND deleted = false
        ),
        fof AS (
            SELECT candidate_id, COUNT(DISTINCT friend_id) AS mutual_count
            FROM (
                SELECT 
                    uf.friend_id,
                    CASE WHEN f.requester_id = uf.friend_id THEN f.receiver_id ELSE f.requester_id END AS candidate_id
                FROM friendships f
                JOIN user_friends uf ON (f.requester_id = uf.friend_id OR f.receiver_id = uf.friend_id)
                WHERE f.status = 'ACCEPTED'
                  AND f.deleted = false
            ) fof_raw
            WHERE candidate_id != :userId
              AND candidate_id NOT IN (SELECT related_id FROM existing_relations WHERE related_id IS NOT NULL)
            GROUP BY candidate_id
        ),
        tf AS (
            SELECT u_id, COUNT(*) AS friend_count
            FROM (
                SELECT requester_id AS u_id FROM friendships WHERE status = 'ACCEPTED' AND deleted = false
                UNION ALL
                SELECT receiver_id AS u_id FROM friendships WHERE status = 'ACCEPTED' AND deleted = false
            ) active_fs
            GROUP BY u_id
        )
        SELECT 
            c.user_id AS user_id,
            c.username AS username,
            COALESCE(c.display_name, 'Người dùng') AS display_name,
            c.avatar_url AS avatar_url,
            COALESCE(c.is_verified, false) AS is_verified,
            COALESCE(fof.mutual_count, 0) AS mutual_friends_count
        FROM user_profiles_cache c
        LEFT JOIN fof ON fof.candidate_id = c.user_id
        LEFT JOIN tf ON tf.u_id = c.user_id
        WHERE c.user_id != :userId
          AND c.user_id NOT IN (SELECT related_id FROM existing_relations WHERE related_id IS NOT NULL)
        ORDER BY 
            COALESCE(fof.mutual_count, 0) DESC,
            COALESCE(tf.friend_count, 0) DESC,
            c.updated_at DESC
    """, countQuery = """
        SELECT COUNT(*)
        FROM user_profiles_cache c
        WHERE c.user_id != :userId
          AND c.user_id NOT IN (
              SELECT CASE WHEN requester_id = :userId THEN receiver_id ELSE requester_id END
              FROM friendships
              WHERE (requester_id = :userId OR receiver_id = :userId)
                AND deleted = false
                AND requester_id IS NOT NULL
                AND receiver_id IS NOT NULL
          )
    """, nativeQuery = true)
    Page<FriendSuggestionProjection> findFriendSuggestions(
            @Param("userId") String userId,
            Pageable pageable
    );
}
