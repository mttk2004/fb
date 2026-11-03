package com.facebookmini.notification.chat.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.util.Pageables;
import com.facebookmini.notification.chat.dto.ChatMessageResponse;
import com.facebookmini.notification.chat.dto.ConversationSummaryResponse;
import com.facebookmini.notification.chat.dto.SendMessageRequest;
import com.facebookmini.notification.chat.entity.ConversationClearedWatermark;
import com.facebookmini.notification.chat.entity.DirectMessage;
import com.facebookmini.notification.chat.redis.RedisChatPublisher;
import com.facebookmini.notification.chat.repository.ConversationClearedWatermarkRepository;
import com.facebookmini.notification.chat.repository.DirectMessageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ChatService {

    private final DirectMessageRepository directMessageRepository;
    private final ConversationClearedWatermarkRepository watermarkRepository;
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

        Optional<ConversationClearedWatermark> watermarkOpt = watermarkRepository
                .findByConversationIdAndUserId(conversationId, currentUserId);

        Page<DirectMessage> messagePage;
        if (watermarkOpt.isPresent()) {
            messagePage = directMessageRepository
                    .findByConversationIdAndCreatedAtAfterOrderByCreatedAtDesc(
                            conversationId, watermarkOpt.get().getClearedAt(), pageable);
        } else {
            messagePage = directMessageRepository
                    .findByConversationIdOrderByCreatedAtDesc(conversationId, pageable);
        }

        Page<ChatMessageResponse> responsePage = messagePage.map(ChatMessageResponse::fromEntity);
        return PagedResponse.from(responsePage);
    }

    @Transactional(readOnly = true)
    public List<ConversationSummaryResponse> getRecentConversations(String currentUserId) {
        List<String> conversationIds = directMessageRepository.findConversationIdsByUserId(currentUserId);
        Map<String, Instant> watermarkMap = watermarkRepository.findByUserId(currentUserId).stream()
                .collect(Collectors.toMap(
                        ConversationClearedWatermark::getConversationId,
                        ConversationClearedWatermark::getClearedAt,
                        (existing, replacement) -> existing.isAfter(replacement) ? existing : replacement
                ));

        List<ConversationSummaryResponse> summaries = new ArrayList<>();

        for (String convId : conversationIds) {
            String[] parts = convId.split("_");
            if (parts.length != 2) continue;

            String otherUserId = parts[0].equals(currentUserId) ? parts[1] : parts[0];
            Instant clearedAt = watermarkMap.get(convId);

            Optional<DirectMessage> lastMsgOpt;
            long unreadCount;

            if (clearedAt != null) {
                lastMsgOpt = directMessageRepository
                        .findFirstByConversationIdAndCreatedAtAfterOrderByCreatedAtDesc(convId, clearedAt);
                if (lastMsgOpt.isEmpty()) {
                    // Người dùng đã xóa cuộc trò chuyện và chưa có tin nhắn mới nào sau thời điểm đó
                    continue;
                }
                unreadCount = directMessageRepository
                        .countByConversationIdAndRecipientIdAndIsReadFalseAndCreatedAtAfter(convId, currentUserId, clearedAt);
            } else {
                lastMsgOpt = directMessageRepository
                        .findFirstByConversationIdOrderByCreatedAtDesc(convId);
                if (lastMsgOpt.isEmpty()) {
                    continue;
                }
                unreadCount = directMessageRepository
                        .countByConversationIdAndRecipientIdAndIsReadFalse(convId, currentUserId);
            }

            DirectMessage lastMsg = lastMsgOpt.get();
            summaries.add(new ConversationSummaryResponse(
                    convId,
                    otherUserId,
                    lastMsg.getContent(),
                    lastMsg.getSenderId(),
                    lastMsg.getCreatedAt(),
                    unreadCount
            ));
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
        Instant now = Instant.now();

        // Áp dụng Watermark pattern: Chỉ ghi nhận thời điểm xóa cho riêng currentUserId,
        // tuyệt đối KHÔNG xoá hoặc cập nhật deleted=true trên bảng direct_messages
        // để bảo toàn toàn bộ lịch sử trò chuyện cho đối phương.
        ConversationClearedWatermark watermark = watermarkRepository
                .findByConversationIdAndUserId(conversationId, currentUserId)
                .orElseGet(() -> ConversationClearedWatermark.builder()
                        .conversationId(conversationId)
                        .userId(currentUserId)
                        .createdAt(now)
                        .build());

        watermark.setClearedAt(now);
        watermark.setUpdatedAt(now);
        watermarkRepository.save(watermark);

        // Đánh dấu đã đọc các tin nhắn trước thời điểm xóa để không làm sai lệch unread count
        directMessageRepository.markConversationAsRead(conversationId, currentUserId, now);

        log.info("Đã ghi nhận watermark xóa cuộc trò chuyện convId={} cho user={} tại {}", conversationId, currentUserId, now);
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(String currentUserId) {
        return directMessageRepository.countByRecipientIdAndIsReadFalse(currentUserId);
    }
}
