package com.facebookmini.notification.chat.service;

import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.notification.chat.dto.ChatMessageResponse;
import com.facebookmini.notification.chat.dto.ConversationSummaryProjection;
import com.facebookmini.notification.chat.dto.SendMessageRequest;
import com.facebookmini.notification.chat.entity.ConversationClearedWatermark;
import com.facebookmini.notification.chat.entity.DirectMessage;
import com.facebookmini.notification.chat.redis.RedisChatPublisher;
import com.facebookmini.notification.chat.repository.ConversationClearedWatermarkRepository;
import com.facebookmini.notification.chat.repository.DirectMessageRepository;
import com.facebookmini.notification.client.FriendshipClient;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ChatServicePolicyTest {

    @Mock
    private DirectMessageRepository directMessageRepository;
    @Mock
    private ConversationClearedWatermarkRepository watermarkRepository;
    @Mock
    private RedisChatPublisher redisChatPublisher;
    @Mock
    private FriendshipClient friendshipClient;
    @Mock
    private StringRedisTemplate stringRedisTemplate;

    private ChatService chatService;

    @BeforeEach
    void setUp() {
        chatService = new ChatService(
                directMessageRepository,
                watermarkRepository,
                redisChatPublisher,
                friendshipClient,
                stringRedisTemplate
        );
    }

    @Test
    @DisplayName("P2: sendMessage rejects sending direct message to an admin-locked recipient")
    void sendMessage_rejectsLockedRecipient() {
        when(friendshipClient.isBlocked("u-1", "u-locked")).thenReturn(false);
        when(stringRedisTemplate.hasKey(RedisCacheConstants.LOCKED_USER_PREFIX + "u-locked")).thenReturn(true);

        assertThatThrownBy(() -> chatService.sendMessage("u-1", new SendMessageRequest("u-locked", "Hello")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.TARGET_USER_BLOCKED);

        verifyNoInteractions(directMessageRepository, redisChatPublisher);
    }

    @Test
    @DisplayName("sendMessage fails open on Redis lock-check outage and trims message content")
    void sendMessage_failsOpenOnRedisErrorAndTrimsContent() {
        when(friendshipClient.isBlocked("u-1", "u-2")).thenReturn(false);
        when(stringRedisTemplate.hasKey(RedisCacheConstants.LOCKED_USER_PREFIX + "u-2"))
                .thenThrow(new RuntimeException("Redis timeout"));
        when(directMessageRepository.save(any(DirectMessage.class))).thenAnswer(inv -> {
            DirectMessage dm = inv.getArgument(0);
            dm.setId("dm-1");
            dm.setCreatedAt(Instant.now());
            return dm;
        });

        ChatMessageResponse res = chatService.sendMessage("u-1", new SendMessageRequest("u-2", "  Xin chào  "));
        assertThat(res.content()).isEqualTo("Xin chào");
        verify(redisChatPublisher).publish(res);
    }

    @Test
    @DisplayName("Watermark isolation: updating user-1 watermark never clears user-2 view or soft-deletes shared messages")
    void watermarkIsolation_betweenParticipants() {
        assertThat(DirectMessage.buildConversationId("u-b", "u-a"))
                .isEqualTo(DirectMessage.buildConversationId("u-a", "u-b"));

        Instant oldClearedAt = Instant.now().minusSeconds(3600);
        ConversationClearedWatermark existing = ConversationClearedWatermark.builder()
                .conversationId("u-a_u-b")
                .userId("u-a")
                .clearedAt(oldClearedAt)
                .build();
        when(watermarkRepository.findByConversationIdAndUserId("u-a_u-b", "u-a"))
                .thenReturn(Optional.of(existing));

        chatService.deleteConversation("u-a", "u-b");
        assertThat(existing.getClearedAt()).isAfterOrEqualTo(oldClearedAt);
        verify(watermarkRepository).save(existing);
        verify(directMessageRepository, never()).softDeleteConversation(anyString(), anyString(), any());

        // Partner u-b still has no watermark and sees full history
        when(watermarkRepository.findByConversationIdAndUserId("u-a_u-b", "u-b")).thenReturn(Optional.empty());
        DirectMessage oldMsg = DirectMessage.builder()
                .id("dm-old").conversationId("u-a_u-b").senderId("u-a").recipientId("u-b").content("Old").build();
        oldMsg.setCreatedAt(oldClearedAt.minusSeconds(60));
        when(directMessageRepository.findByConversationIdOrderByCreatedAtDesc(eq("u-a_u-b"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(oldMsg)));

        assertThat(chatService.getConversationMessages("u-b", "u-a", 0, 10).content()).hasSize(1);
    }

    @Test
    @DisplayName("getRecentConversations defaults null unreadCount projection to 0")
    void getRecentConversations_nullUnreadDefaultsToZero() {
        ConversationSummaryProjection proj = mock(ConversationSummaryProjection.class);
        when(proj.getConversationId()).thenReturn("u-1_u-2");
        when(proj.getOtherUserId()).thenReturn("u-2");
        when(proj.getLastMessage()).thenReturn("Hi");
        when(proj.getLastSenderId()).thenReturn("u-1");
        when(proj.getLastMessageAt()).thenReturn(Instant.now());
        when(proj.getUnreadCount()).thenReturn(null);
        when(directMessageRepository.findRecentConversationSummaries("u-1")).thenReturn(List.of(proj));

        assertThat(chatService.getRecentConversations("u-1").getFirst().unreadCount()).isZero();
    }

    @Test
    @DisplayName("notification FriendshipClient sends X-Internal-Secret & X-User-Id and fails open on HTTP 500")
    void friendshipClient_headersAndFailOpen() throws Exception {
        AtomicReference<String> seenSecret = new AtomicReference<>();
        AtomicReference<String> seenUser = new AtomicReference<>();
        AtomicReference<Integer> statusCode = new AtomicReference<>(200);
        AtomicReference<String> bodyJson = new AtomicReference<>(
                "{\"code\":200,\"data\":{\"targetUserId\":\"u-2\",\"status\":\"BLOCKED_BY_ME\"}}");

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/friends/status/", ex -> {
            seenSecret.set(ex.getRequestHeaders().getFirst(SecurityConstants.INTERNAL_SECRET_HEADER));
            seenUser.set(ex.getRequestHeaders().getFirst(SecurityConstants.USER_ID_HEADER));
            byte[] bytes = bodyJson.get().getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().set("Content-Type", "application/json");
            ex.sendResponseHeaders(statusCode.get(), bytes.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        try {
            FriendshipClient client = new FriendshipClient("http://127.0.0.1:" + server.getAddress().getPort(), "sec-xyz");

            assertThat(client.isBlocked(null, "u-2")).isFalse();
            assertThat(client.isBlocked("u-1", "u-1")).isFalse();

            assertThat(client.isBlocked("u-1", "u-2")).isTrue();
            assertThat(seenSecret.get()).isEqualTo("sec-xyz");
            assertThat(seenUser.get()).isEqualTo("u-1");

            bodyJson.set("{\"code\":200,\"data\":{\"targetUserId\":\"u-2\",\"status\":\"FRIENDS\"}}");
            assertThat(client.isBlocked("u-1", "u-2")).isFalse();

            statusCode.set(500);
            bodyJson.set("{\"code\":1001}");
            assertThat(client.isBlocked("u-1", "u-2")).isFalse(); // fail-open
        } finally {
            server.stop(0);
        }
    }
}
