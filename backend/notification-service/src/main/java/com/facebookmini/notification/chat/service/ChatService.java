package com.facebookmini.notification.chat.service;

import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.util.Pageables;
import com.facebookmini.notification.chat.dto.ChatMessageResponse;
import com.facebookmini.notification.chat.dto.ConversationSummaryProjection;
import com.facebookmini.notification.chat.dto.ConversationSummaryResponse;
import com.facebookmini.notification.chat.dto.SendMessageRequest;
import com.facebookmini.notification.chat.entity.ConversationClearedWatermark;
import com.facebookmini.notification.chat.entity.DirectMessage;
import com.facebookmini.notification.chat.redis.RedisChatPublisher;
import com.facebookmini.notification.chat.repository.ConversationClearedWatermarkRepository;
import com.facebookmini.notification.chat.repository.DirectMessageRepository;
import com.facebookmini.notification.client.FriendshipClient;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Slf4j
public class ChatService {

    private final DirectMessageRepository directMessageRepository;
    private final ConversationClearedWatermarkRepository watermarkRepository;
    private final RedisChatPublisher redisChatPublisher;
    private final FriendshipClient friendshipClient;
    private final StringRedisTemplate stringRedisTemplate;

    public ChatService(
            DirectMessageRepository directMessageRepository,
            ConversationClearedWatermarkRepository watermarkRepository,
            RedisChatPublisher redisChatPublisher,
            FriendshipClient friendshipClient
    ) {
        this(directMessageRepository, watermarkRepository, redisChatPublisher, friendshipClient, null);
    }

    @Autowired
    public ChatService(
            DirectMessageRepository directMessageRepository,
            ConversationClearedWatermarkRepository watermarkRepository,
            RedisChatPublisher redisChatPublisher,
            FriendshipClient friendshipClient,
            StringRedisTemplate stringRedisTemplate
    ) {
        this.directMessageRepository = directMessageRepository;
        this.watermarkRepository = watermarkRepository;
        this.redisChatPublisher = redisChatPublisher;
        this.friendshipClient = friendshipClient;
        this.stringRedisTemplate = stringRedisTemplate;
    }

    @Transactional
    public ChatMessageResponse sendMessage(String senderId, SendMessageRequest request) {
        if (senderId.equals(request.recipientId())) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST_BODY);
        }

        if (friendshipClient.isBlocked(senderId, request.recipientId())) {
            throw new BusinessException(ErrorCode.USER_IS_BLOCKED);
        }

        if (isRecipientLocked(request.recipientId())) {
            throw new BusinessException(ErrorCode.TARGET_USER_BLOCKED);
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
        // Loại bỏ hoàn toàn N+1 query: 1 câu Native SQL với Window Function ROW_NUMBER()
        // kết hợp LEFT JOIN conversation_cleared_watermarks
        List<ConversationSummaryProjection> projections = directMessageRepository
                .findRecentConversationSummaries(currentUserId);

        return projections.stream()
                .map(p -> new ConversationSummaryResponse(
                        p.getConversationId(),
                        p.getOtherUserId(),
                        p.getLastMessage(),
                        p.getLastSenderId(),
                        p.getLastMessageAt(),
                        p.getUnreadCount() != null ? p.getUnreadCount() : 0L
                ))
                .toList();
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

    private boolean isRecipientLocked(String recipientId) {
        if (stringRedisTemplate == null || recipientId == null || recipientId.isBlank()) {
            return false;
        }
        try {
            return Boolean.TRUE.equals(stringRedisTemplate.hasKey(RedisCacheConstants.LOCKED_USER_PREFIX + recipientId));
        } catch (Exception e) {
            log.warn("Fallback Fail-Open: Không thể kiểm tra trạng thái khóa trên Redis cho recipientId={}: {}",
                    recipientId, e.getMessage());
            return false;
        }
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(String currentUserId) {
        return directMessageRepository.countByRecipientIdAndIsReadFalse(currentUserId);
    }
}
