package com.facebookmini.notification.chat.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.notification.chat.dto.ChatMessageResponse;
import com.facebookmini.notification.chat.dto.ConversationSummaryResponse;
import com.facebookmini.notification.chat.dto.SendMessageRequest;
import com.facebookmini.notification.chat.entity.DirectMessage;
import com.facebookmini.notification.chat.redis.RedisChatPublisher;
import com.facebookmini.notification.chat.repository.DirectMessageRepository;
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
    private RedisChatPublisher redisChatPublisher;

    private ChatService chatService;

    @BeforeEach
    void setUp() {
        chatService = new ChatService(directMessageRepository, redisChatPublisher);
    }

    @Test
    @DisplayName("sendMessage should save message and publish to Redis Pub/Sub")
    void testSendMessage_success() {
        SendMessageRequest request = new SendMessageRequest("user-2", "Xin chào bạn!");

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
    @DisplayName("getConversationMessages should return paged messages")
    void testGetConversationMessages() {
        DirectMessage msg = DirectMessage.builder()
                .id("msg-1")
                .conversationId("user-1_user-2")
                .senderId("user-1")
                .recipientId("user-2")
                .content("Hello")
                .isRead(true)
                .build();
        msg.setCreatedAt(Instant.now());

        when(directMessageRepository.findByConversationIdOrderByCreatedAtDesc(eq("user-1_user-2"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(msg)));

        PagedResponse<ChatMessageResponse> result = chatService.getConversationMessages("user-1", "user-2", 0, 10);

        assertEquals(1, result.content().size());
        assertEquals("Hello", result.content().get(0).content());
    }

    @Test
    @DisplayName("getRecentConversations should return sorted summaries with unread count")
    void testGetRecentConversations() {
        when(directMessageRepository.findConversationIdsByUserId("user-1"))
                .thenReturn(List.of("user-1_user-2"));

        DirectMessage lastMsg = DirectMessage.builder()
                .id("msg-10")
                .conversationId("user-1_user-2")
                .senderId("user-2")
                .recipientId("user-1")
                .content("Tin nhắn mới nhất")
                .isRead(false)
                .build();
        lastMsg.setCreatedAt(Instant.now());

        when(directMessageRepository.findFirstByConversationIdOrderByCreatedAtDesc("user-1_user-2"))
                .thenReturn(Optional.of(lastMsg));
        when(directMessageRepository.countByConversationIdAndRecipientIdAndIsReadFalse("user-1_user-2", "user-1"))
                .thenReturn(2L);

        List<ConversationSummaryResponse> summaries = chatService.getRecentConversations("user-1");

        assertEquals(1, summaries.size());
        assertEquals("user-2", summaries.get(0).otherUserId());
        assertEquals("Tin nhắn mới nhất", summaries.get(0).lastMessage());
        assertEquals(2L, summaries.get(0).unreadCount());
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
    @DisplayName("deleteConversation should call repository softDeleteConversation")
    void testDeleteConversation() {
        when(directMessageRepository.softDeleteConversation(eq("user-1_user-2"), eq("user-1"), any(Instant.class)))
                .thenReturn(5);

        assertDoesNotThrow(() -> chatService.deleteConversation("user-1", "user-2"));

        verify(directMessageRepository).softDeleteConversation(eq("user-1_user-2"), eq("user-1"), any(Instant.class));
    }
}
