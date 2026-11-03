package com.facebookmini.notification.chat.repository;

import com.facebookmini.notification.chat.entity.ConversationClearedWatermark;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ConversationClearedWatermarkRepository extends JpaRepository<ConversationClearedWatermark, String> {

    Optional<ConversationClearedWatermark> findByConversationIdAndUserId(String conversationId, String userId);

    List<ConversationClearedWatermark> findByUserId(String userId);
}
