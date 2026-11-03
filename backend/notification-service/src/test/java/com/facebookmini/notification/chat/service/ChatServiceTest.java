package com.facebookmini.notification.chat.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ChatServiceTest {

    @Mock
    private DirectMessageRepository directMessageRepository;

    @Mock
    private ConversationClearedWatermarkRepository watermarkRepository;

    @Mock
    private RedisChatPublisher redisChatPublisher;

    @Mock
    private FriendshipClient friendshipClient;

    private ChatService chatService;

    @BeforeEach
    void setUp() {
        chatService = new ChatService(directMessageRepository, watermarkRepository, redisChatPublisher, friendshipClient);
    }

    @Test
    @DisplayName("sendMessage should save message and publish to Redis Pub/Sub")
    void testSendMessage_success() {
        SendMessageRequest request = new SendMessageRequest("user-2", "Xin chào bạn!");
        when(friendshipClient.isBlocked("user-1", "user-2")).thenReturn(false);

        DirectMessage savedMessage = DirectMessage.builder()
                .id("msg-1")
                .conversationId("user-1_user-2")
                .senderId("user-1")
                .recipientId("user-2")
                .content("Xin chào bạn!")
                .isRead(false)
                .build();
        savedMessage.setCreatedAt(Instant.now());

        when(directMessageRepository.save(any(DirectMessage.class))).thenReturn(savedMessage);

        ChatMessageResponse response = chatService.sendMessage("user-1", request);

        assertNotNull(response);
        assertEquals("msg-1", response.id());
        assertEquals("user-1_user-2", response.conversationId());
        assertEquals("Xin chào bạn!", response.content());

        ArgumentCaptor<DirectMessage> captor = ArgumentCaptor.forClass(DirectMessage.class);
        verify(directMessageRepository).save(captor.capture());
        assertEquals("user-1_user-2", captor.getValue().getConversationId());
        verify(redisChatPublisher).publish(any(ChatMessageResponse.class));
    }

    @Test
    @DisplayName("sendMessage should throw BAD_REQUEST when sending message to oneself")
    void testSendMessage_toSelf_throwsException() {
        SendMessageRequest request = new SendMessageRequest("user-1", "Tự gửi tin nhắn");

        BusinessException ex = assertThrows(BusinessException.class,
                () -> chatService.sendMessage("user-1", request));

        assertEquals(ErrorCode.INVALID_REQUEST_BODY, ex.getErrorCode());
        verify(directMessageRepository, never()).save(any());
        verify(redisChatPublisher, never()).publish(any());
    }

    @Test
    @DisplayName("sendMessage should throw USER_IS_BLOCKED when sender or recipient is blocked")
    void testSendMessage_whenBlocked_throwsException() {
        SendMessageRequest request = new SendMessageRequest("user-2", "Tin nhắn từ người bị chặn");
        when(friendshipClient.isBlocked("user-1", "user-2")).thenReturn(true);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> chatService.sendMessage("user-1", request));

        assertEquals(ErrorCode.USER_IS_BLOCKED, ex.getErrorCode());
        verify(directMessageRepository, never()).save(any());
        verify(redisChatPublisher, never()).publish(any());
    }

    @Test
    @DisplayName("getConversationMessages without watermark should return all messages")
    void testGetConversationMessages_withoutWatermark() {
        DirectMessage msg = DirectMessage.builder()
                .id("msg-1")
                .conversationId("user-1_user-2")
                .senderId("user-1")
                .recipientId("user-2")
                .content("Hello")
                .isRead(true)
                .build();
        msg.setCreatedAt(Instant.now());

        when(watermarkRepository.findByConversationIdAndUserId("user-1_user-2", "user-1"))
                .thenReturn(Optional.empty());
        when(directMessageRepository.findByConversationIdOrderByCreatedAtDesc(eq("user-1_user-2"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(msg)));

        PagedResponse<ChatMessageResponse> result = chatService.getConversationMessages("user-1", "user-2", 0, 10);

        assertEquals(1, result.content().size());
        assertEquals("Hello", result.content().get(0).content());
        verify(directMessageRepository).findByConversationIdOrderByCreatedAtDesc(eq("user-1_user-2"), any(Pageable.class));
        verify(directMessageRepository, never()).findByConversationIdAndCreatedAtAfterOrderByCreatedAtDesc(any(), any(), any());
    }

    @Test
    @DisplayName("getConversationMessages with watermark should only return messages created after clearedAt")
    void testGetConversationMessages_withWatermark() {
        Instant clearedAt = Instant.now().minusSeconds(60);
        ConversationClearedWatermark watermark = ConversationClearedWatermark.builder()
                .conversationId("user-1_user-2")
                .userId("user-1")
                .clearedAt(clearedAt)
                .build();

        DirectMessage newMsg = DirectMessage.builder()
                .id("msg-2")
                .conversationId("user-1_user-2")
                .senderId("user-2")
                .recipientId("user-1")
                .content("Tin nhắn mới sau khi xóa")
                .isRead(false)
                .build();
        newMsg.setCreatedAt(Instant.now());

        when(watermarkRepository.findByConversationIdAndUserId("user-1_user-2", "user-1"))
                .thenReturn(Optional.of(watermark));
        when(directMessageRepository.findByConversationIdAndCreatedAtAfterOrderByCreatedAtDesc(
                eq("user-1_user-2"), eq(clearedAt), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(newMsg)));

        PagedResponse<ChatMessageResponse> result = chatService.getConversationMessages("user-1", "user-2", 0, 10);

        assertEquals(1, result.content().size());
        assertEquals("Tin nhắn mới sau khi xóa", result.content().get(0).content());
        verify(directMessageRepository).findByConversationIdAndCreatedAtAfterOrderByCreatedAtDesc(
                eq("user-1_user-2"), eq(clearedAt), any(Pageable.class));
        verify(directMessageRepository, never()).findByConversationIdOrderByCreatedAtDesc(any(), any());
    }

    @Test
    @DisplayName("getRecentConversations should return mapped summaries from repository query without N+1")
    void testGetRecentConversations() {
        ConversationSummaryProjection projection = mock(ConversationSummaryProjection.class);
        Instant now = Instant.now();
        when(projection.getConversationId()).thenReturn("user-1_user-2");
        when(projection.getOtherUserId()).thenReturn("user-2");
        when(projection.getLastMessage()).thenReturn("Tin nhắn mới nhất");
        when(projection.getLastSenderId()).thenReturn("user-2");
        when(projection.getLastMessageAt()).thenReturn(now);
        when(projection.getUnreadCount()).thenReturn(2L);

        when(directMessageRepository.findRecentConversationSummaries("user-1"))
                .thenReturn(List.of(projection));

        List<ConversationSummaryResponse> summaries = chatService.getRecentConversations("user-1");

        assertEquals(1, summaries.size());
        assertEquals("user-1_user-2", summaries.get(0).conversationId());
        assertEquals("user-2", summaries.get(0).otherUserId());
        assertEquals("Tin nhắn mới nhất", summaries.get(0).lastMessage());
        assertEquals("user-2", summaries.get(0).lastSenderId());
        assertEquals(now, summaries.get(0).lastMessageAt());
        assertEquals(2L, summaries.get(0).unreadCount());

        verify(directMessageRepository).findRecentConversationSummaries("user-1");
    }

    @Test
    @DisplayName("markConversationAsRead should call repository update")
    void testMarkConversationAsRead() {
        when(directMessageRepository.markConversationAsRead(eq("user-1_user-2"), eq("user-1"), any(Instant.class)))
                .thenReturn(3);

        assertDoesNotThrow(() -> chatService.markConversationAsRead("user-1", "user-2"));

        verify(directMessageRepository).markConversationAsRead(eq("user-1_user-2"), eq("user-1"), any(Instant.class));
    }

    @Test
    @DisplayName("deleteConversation should save watermark and mark previous messages read without soft deleting messages")
    void testDeleteConversation_watermarkPattern() {
        when(watermarkRepository.findByConversationIdAndUserId("user-1_user-2", "user-1"))
                .thenReturn(Optional.empty());

        assertDoesNotThrow(() -> chatService.deleteConversation("user-1", "user-2"));

        ArgumentCaptor<ConversationClearedWatermark> watermarkCaptor = ArgumentCaptor.forClass(ConversationClearedWatermark.class);
        verify(watermarkRepository).save(watermarkCaptor.capture());

        ConversationClearedWatermark savedWatermark = watermarkCaptor.getValue();
        assertEquals("user-1_user-2", savedWatermark.getConversationId());
        assertEquals("user-1", savedWatermark.getUserId());
        assertNotNull(savedWatermark.getClearedAt());

        // Verify markConversationAsRead was called so unread counts are cleared
        verify(directMessageRepository).markConversationAsRead(eq("user-1_user-2"), eq("user-1"), any(Instant.class));
        // Verify softDeleteConversation was NOT called, preserving partner's chat history!
        verify(directMessageRepository, never()).softDeleteConversation(any(), any(), any());
    }

    @Test
    @DisplayName("getUnreadCount should return unread count from repository")
    void testGetUnreadCount() {
        when(directMessageRepository.countByRecipientIdAndIsReadFalse("user-1")).thenReturn(5L);

        long count = chatService.getUnreadCount("user-1");

        assertEquals(5L, count);
        verify(directMessageRepository).countByRecipientIdAndIsReadFalse("user-1");
    }
}
