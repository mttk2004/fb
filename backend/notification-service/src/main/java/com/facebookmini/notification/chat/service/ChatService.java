package com.facebookmini.notification.chat.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.util.Pageables;
import com.facebookmini.notification.chat.dto.ChatMessageResponse;
import com.facebookmini.notification.chat.dto.ConversationSummaryResponse;
import com.facebookmini.notification.chat.dto.SendMessageRequest;
import com.facebookmini.notification.chat.entity.DirectMessage;
import com.facebookmini.notification.chat.redis.RedisChatPublisher;
import com.facebookmini.notification.chat.repository.DirectMessageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class ChatService {

    private final DirectMessageRepository directMessageRepository;
    private final RedisChatPublisher redisChatPublisher;

    @Transactional
    public ChatMessageResponse sendMessage(String senderId, SendMessageRequest request) {
        if (senderId.equals(request.recipientId())) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST_BODY);
        }

        String conversationId = DirectMessage.buildConversationId(senderId, request.recipientId());

        DirectMessage message = DirectMessage.builder()
                .conversationId(conversationId)
                .senderId(senderId)
                .recipientId(request.recipientId())
                .content(request.content().trim())
                .isRead(false)
                .build();

        DirectMessage savedMessage = directMessageRepository.save(message);
        ChatMessageResponse response = ChatMessageResponse.fromEntity(savedMessage);

        // Phát tán tin nhắn thời gian thực qua Redis Pub/Sub -> WebSocket STOMP
        redisChatPublisher.publish(response);

        log.info("Đã gửi tin nhắn trực tiếp: convId={}, senderId={}, recipientId={}",
                conversationId, senderId, request.recipientId());

        return response;
    }

    @Transactional(readOnly = true)
    public PagedResponse<ChatMessageResponse> getConversationMessages(
            String currentUserId,
            String otherUserId,
            int page,
            int size
    ) {
        String conversationId = DirectMessage.buildConversationId(currentUserId, otherUserId);
        Pageable pageable = Pageables.of(page, size);

        Page<DirectMessage> messagePage = directMessageRepository
                .findByConversationIdOrderByCreatedAtDesc(conversationId, pageable);

        Page<ChatMessageResponse> responsePage = messagePage.map(ChatMessageResponse::fromEntity);
        return PagedResponse.from(responsePage);
    }

    @Transactional(readOnly = true)
    public List<ConversationSummaryResponse> getRecentConversations(String currentUserId) {
        List<String> conversationIds = directMessageRepository.findConversationIdsByUserId(currentUserId);
        List<ConversationSummaryResponse> summaries = new ArrayList<>();

        for (String convId : conversationIds) {
            String[] parts = convId.split("_");
            if (parts.length != 2) continue;

            String otherUserId = parts[0].equals(currentUserId) ? parts[1] : parts[0];
            Optional<DirectMessage> lastMsgOpt = directMessageRepository
                    .findFirstByConversationIdOrderByCreatedAtDesc(convId);

            if (lastMsgOpt.isPresent()) {
                DirectMessage lastMsg = lastMsgOpt.get();
                long unreadCount = directMessageRepository
                        .countByConversationIdAndRecipientIdAndIsReadFalse(convId, currentUserId);

                summaries.add(new ConversationSummaryResponse(
                        convId,
                        otherUserId,
                        lastMsg.getContent(),
                        lastMsg.getSenderId(),
                        lastMsg.getCreatedAt(),
                        unreadCount
                ));
            }
        }

        // Sắp xếp các cuộc trò chuyện theo tin nhắn gần nhất
        summaries.sort(Comparator.comparing(ConversationSummaryResponse::lastMessageAt).reversed());
        return summaries;
    }

    @Transactional
    public void markConversationAsRead(String currentUserId, String otherUserId) {
        String conversationId = DirectMessage.buildConversationId(currentUserId, otherUserId);
        int updatedCount = directMessageRepository.markConversationAsRead(conversationId, currentUserId, Instant.now());
        log.info("Đã đánh dấu đã đọc {} tin nhắn trong convId={} cho user={}", updatedCount, conversationId, currentUserId);
    }

    @Transactional
    public void deleteConversation(String currentUserId, String otherUserId) {
        String conversationId = DirectMessage.buildConversationId(currentUserId, otherUserId);
        int deletedCount = directMessageRepository.softDeleteConversation(conversationId, currentUserId, Instant.now());
        log.info("Đã xóa cuộc trò chuyện convId={} ({} tin nhắn) bởi user={}", conversationId, deletedCount, currentUserId);
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(String currentUserId) {
        return directMessageRepository.countByRecipientIdAndIsReadFalse(currentUserId);
    }
}
