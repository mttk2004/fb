package com.facebookmini.notification.repository;

import com.facebookmini.notification.entity.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Optional;

@Repository
public interface NotificationRepository extends JpaRepository<Notification, String> {

    Page<Notification> findByRecipientIdOrderByCreatedAtDesc(String recipientId, Pageable pageable);

    long countByRecipientIdAndIsReadFalse(String recipientId);

    boolean existsByEventId(String eventId);

    Optional<Notification> findByEventId(String eventId);

    Optional<Notification> findByIdAndRecipientId(String id, String recipientId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Notification n SET n.isRead = true, n.updatedAt = :now WHERE n.recipientId = :recipientId AND n.isRead = false AND n.deleted = false")
    int markAllAsReadByRecipientId(@Param("recipientId") String recipientId, @Param("now") Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Notification n SET n.deleted = true, n.deletedAt = :now, n.deletedBy = :recipientId, n.updatedAt = :now WHERE n.recipientId = :recipientId AND n.deleted = false")
    int softDeleteAllByRecipientId(@Param("recipientId") String recipientId, @Param("now") Instant now);
}
