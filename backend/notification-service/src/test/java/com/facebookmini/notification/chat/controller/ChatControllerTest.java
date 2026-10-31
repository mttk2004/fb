package com.facebookmini.notification.chat.controller;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.resolver.CurrentUserIdArgumentResolver;
import com.facebookmini.notification.chat.dto.ChatMessageResponse;
import com.facebookmini.notification.chat.dto.ConversationSummaryResponse;
import com.facebookmini.notification.chat.dto.SendMessageRequest;
import com.facebookmini.notification.chat.service.ChatService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class ChatControllerTest {

    @Mock
    private ChatService chatService;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        ChatController controller = new ChatController(chatService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setCustomArgumentResolvers(new CurrentUserIdArgumentResolver())
                .build();
    }

    @Test
    @DisplayName("POST /api/v1/chats/messages should send message and return 200")
    void testSendMessage() throws Exception {
        SendMessageRequest request = new SendMessageRequest("user-2", "Chào bạn");
        ChatMessageResponse response = new ChatMessageResponse(
                "msg-1", "user-1_user-2", "user-1", "user-2", "Chào bạn", false, Instant.now()
        );

        when(chatService.sendMessage(eq("user-1"), any(SendMessageRequest.class))).thenReturn(response);

        mockMvc.perform(post("/api/v1/chats/messages")
                        .header(SecurityConstants.USER_ID_HEADER, "user-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.content").value("Chào bạn"));

        verify(chatService).sendMessage(eq("user-1"), any(SendMessageRequest.class));
    }

    @Test
    @DisplayName("GET /api/v1/chats/conversations should return conversation list")
    void testGetRecentConversations() throws Exception {
        ConversationSummaryResponse summary = new ConversationSummaryResponse(
                "user-1_user-2", "user-2", "Hi", "user-2", Instant.now(), 1L
        );
        when(chatService.getRecentConversations("user-1")).thenReturn(List.of(summary));

        mockMvc.perform(get("/api/v1/chats/conversations")
                        .header(SecurityConstants.USER_ID_HEADER, "user-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data[0].otherUserId").value("user-2"));

        verify(chatService).getRecentConversations("user-1");
    }

    @Test
    @DisplayName("GET /api/v1/chats/conversations/{otherUserId}/messages should return messages")
    void testGetMessages() throws Exception {
        ChatMessageResponse msg = new ChatMessageResponse(
                "msg-1", "user-1_user-2", "user-2", "user-1", "Hi", false, Instant.now()
        );
        PagedResponse<ChatMessageResponse> paged = PagedResponse.from(new PageImpl<>(List.of(msg), PageRequest.of(0, 20), 1));
        when(chatService.getConversationMessages(eq("user-1"), eq("user-2"), eq(0), eq(20)))
                .thenReturn(paged);

        mockMvc.perform(get("/api/v1/chats/conversations/{otherUserId}/messages", "user-2")
                        .header(SecurityConstants.USER_ID_HEADER, "user-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.content[0].content").value("Hi"));
    }

    @Test
    @DisplayName("PUT /api/v1/chats/conversations/{otherUserId}/read should mark conversation as read")
    void testMarkAsRead() throws Exception {
        mockMvc.perform(put("/api/v1/chats/conversations/{otherUserId}/read", "user-2")
                        .header(SecurityConstants.USER_ID_HEADER, "user-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));

        verify(chatService).markConversationAsRead("user-1", "user-2");
    }

    @Test
    @DisplayName("DELETE /api/v1/chats/conversations/{otherUserId} should delete conversation")
    void testDeleteConversation() throws Exception {
        mockMvc.perform(delete("/api/v1/chats/conversations/{otherUserId}", "user-2")
                        .header(SecurityConstants.USER_ID_HEADER, "user-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));

        verify(chatService).deleteConversation("user-1", "user-2");
    }

    @Test
    @DisplayName("GET /api/v1/chats/unread-count should return unread count")
    void testGetUnreadCount() throws Exception {
        when(chatService.getUnreadCount("user-1")).thenReturn(3L);

        mockMvc.perform(get("/api/v1/chats/unread-count")
                        .header(SecurityConstants.USER_ID_HEADER, "user-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.unreadCount").value(3));
    }
}
