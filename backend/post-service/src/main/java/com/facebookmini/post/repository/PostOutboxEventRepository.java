package com.facebookmini.post.repository;

import com.facebookmini.post.entity.PostOutboxEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface PostOutboxEventRepository extends JpaRepository<PostOutboxEvent, String> {

    @Query(value = """
        SELECT * FROM post_outbox_events 
        WHERE status = 'PENDING' 
           OR (status = 'SENDING' AND processed_at < :staleThreshold)
        ORDER BY created_at ASC 
        LIMIT :limit 
        FOR UPDATE SKIP LOCKED
    """, nativeQuery = true)
    List<PostOutboxEvent> findPendingEventsForProcessing(
            @Param("staleThreshold") Instant staleThreshold,
            @Param("limit") int limit
    );

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE PostOutboxEvent o SET o.status = 'SENT', o.processedAt = :now, o.errorMessage = null WHERE o.id = :id")
    int markAsSent(@Param("id") String id, @Param("now") Instant now);

    @Modifying
    @Query(value = "DELETE FROM post_outbox_events WHERE status = 'SENT' AND processed_at < :retentionThreshold", nativeQuery = true)
    int deleteSentEventsBefore(@Param("retentionThreshold") Instant retentionThreshold);
}
