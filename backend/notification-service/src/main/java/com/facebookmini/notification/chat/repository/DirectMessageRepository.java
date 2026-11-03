package com.facebookmini.notification.chat.repository;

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
