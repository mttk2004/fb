package com.facebookmini.auth.repository;


import com.facebookmini.auth.entity.OutboxEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface OutboxEventRepository extends JpaRepository<OutboxEvent, String> {

    @Query(value = """
        SELECT * FROM outbox_events 
        WHERE status = 'PENDING' 
           OR (status = 'SENDING' AND processed_at < :staleThreshold)
        ORDER BY created_at ASC 
        LIMIT :limit 
        FOR UPDATE SKIP LOCKED
    """, nativeQuery = true)
    List<OutboxEvent> findPendingEventsForProcessing(
            @Param("staleThreshold") Instant staleThreshold,
            @Param("limit") int limit
    );

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE OutboxEvent o SET o.status = 'SENT', o.processedAt = :now, o.errorMessage = null WHERE o.id = :id")
    int markAsSent(@Param("id") String id, @Param("now") Instant now);

    @Modifying
    @Query(value = "DELETE FROM outbox_events WHERE status = 'SENT' AND processed_at < :retentionThreshold", nativeQuery = true)
    int deleteSentEventsBefore(@Param("retentionThreshold") Instant retentionThreshold);
}
