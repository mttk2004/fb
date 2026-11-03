package com.facebookmini.notification.chat.repository;

import com.facebookmini.notification.chat.dto.ConversationSummaryProjection;
import com.facebookmini.notification.chat.entity.DirectMessage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface DirectMessageRepository extends JpaRepository<DirectMessage, String> {

    Page<DirectMessage> findByConversationIdOrderByCreatedAtDesc(String conversationId, Pageable pageable);

    Page<DirectMessage> findByConversationIdAndCreatedAtAfterOrderByCreatedAtDesc(String conversationId, Instant createdAt, Pageable pageable);

    Optional<DirectMessage> findFirstByConversationIdOrderByCreatedAtDesc(String conversationId);

    Optional<DirectMessage> findFirstByConversationIdAndCreatedAtAfterOrderByCreatedAtDesc(String conversationId, Instant createdAt);

    @Query(value = """
        WITH user_watermarks AS (
            SELECT conversation_id, cleared_at
            FROM conversation_cleared_watermarks
            WHERE user_id = :userId
        ),
        filtered_messages AS (
            SELECT 
                m.id,
                m.conversation_id,
                m.sender_id,
                m.recipient_id,
                m.content,
                m.created_at,
                m.is_read
            FROM direct_messages m
            LEFT JOIN user_watermarks w ON w.conversation_id = m.conversation_id
            WHERE (m.sender_id = :userId OR m.recipient_id = :userId)
              AND m.deleted = FALSE
              AND (w.cleared_at IS NULL OR m.created_at > w.cleared_at)
        ),
        ranked_messages AS (
            SELECT 
                f.id,
                f.conversation_id,
                f.sender_id,
                f.recipient_id,
                f.content,
                f.created_at,
                ROW_NUMBER() OVER (PARTITION BY f.conversation_id ORDER BY f.created_at DESC) as rn
            FROM filtered_messages f
        ),
        unread_counts AS (
            SELECT f.conversation_id, COUNT(*) as unread_count
            FROM filtered_messages f
            WHERE f.recipient_id = :userId AND f.is_read = FALSE
            GROUP BY f.conversation_id
        )
        SELECT 
            r.conversation_id AS conversation_id,
            CASE WHEN r.sender_id = :userId THEN r.recipient_id ELSE r.sender_id END AS other_user_id,
            r.content AS last_message,
            r.sender_id AS last_sender_id,
            r.created_at AS last_message_at,
            COALESCE(u.unread_count, 0) AS unread_count
        FROM ranked_messages r
        LEFT JOIN unread_counts u ON u.conversation_id = r.conversation_id
        WHERE r.rn = 1
        ORDER BY r.created_at DESC
    """, nativeQuery = true)
    List<ConversationSummaryProjection> findRecentConversationSummaries(@Param("userId") String userId);

    @Query("SELECT DISTINCT m.conversationId FROM DirectMessage m WHERE m.senderId = :userId OR m.recipientId = :userId")
    List<String> findConversationIdsByUserId(@Param("userId") String userId);

    long countByRecipientIdAndIsReadFalse(String recipientId);

    long countByConversationIdAndRecipientIdAndIsReadFalse(String conversationId, String recipientId);

    long countByConversationIdAndRecipientIdAndIsReadFalseAndCreatedAtAfter(String conversationId, String recipientId, Instant createdAt);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE DirectMessage m SET m.isRead = true, m.updatedAt = :now WHERE m.conversationId = :conversationId AND m.recipientId = :currentUserId AND m.isRead = false AND m.deleted = false")
    int markConversationAsRead(
            @Param("conversationId") String conversationId,
            @Param("currentUserId") String currentUserId,
            @Param("now") Instant now
    );

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE DirectMessage m SET m.deleted = true, m.deletedAt = :now, m.deletedBy = :currentUserId, m.updatedAt = :now WHERE m.conversationId = :conversationId AND m.deleted = false")
    int softDeleteConversation(
            @Param("conversationId") String conversationId,
            @Param("currentUserId") String currentUserId,
            @Param("now") Instant now
    );
}
