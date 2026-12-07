package com.facebookmini.notification.config;

import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.StompWebSocketEndpointRegistration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WebSocketConfigTest {

    @Mock
    private JwtService jwtService;
    @Mock
    private StringRedisTemplate stringRedisTemplate;
    @Mock
    private MessageChannel messageChannel;

    private WebSocketConfig webSocketConfig;
    private ChannelInterceptor interceptor;

    @BeforeEach
    void setUp() {
        webSocketConfig = new WebSocketConfig(jwtService, stringRedisTemplate);
        ReflectionTestUtils.setField(webSocketConfig, "allowedOriginPatterns", new String[]{"http://localhost:3000"});

        ChannelRegistration registration = mock(ChannelRegistration.class);
        ArgumentCaptor<ChannelInterceptor> captor = ArgumentCaptor.forClass(ChannelInterceptor.class);
        webSocketConfig.configureClientInboundChannel(registration);
        verify(registration).interceptors(captor.capture());
        interceptor = captor.getValue();
    }

    @Test
    @DisplayName("registerStompEndpoints and configureMessageBroker register endpoints and prefixes")
    void endpointsAndBrokerConfig() {
        StompEndpointRegistry registry = mock(StompEndpointRegistry.class);
        StompWebSocketEndpointRegistration endpointReg = mock(StompWebSocketEndpointRegistration.class);
        when(registry.addEndpoint("/ws/notifications")).thenReturn(endpointReg);
        when(endpointReg.setAllowedOriginPatterns(any(String[].class))).thenReturn(endpointReg);

        webSocketConfig.registerStompEndpoints(registry);
        verify(registry, times(2)).addEndpoint("/ws/notifications");
        verify(endpointReg).withSockJS();

        MessageBrokerRegistry brokerRegistry = mock(MessageBrokerRegistry.class);
        webSocketConfig.configureMessageBroker(brokerRegistry);
        verify(brokerRegistry).enableSimpleBroker("/topic", "/queue");
        verify(brokerRegistry).setApplicationDestinationPrefixes("/app");
    }

    @Test
    @DisplayName("CONNECT authenticates Bearer token from Authorization or X-Authorization header")
    void connect_validTokens() {
        when(stringRedisTemplate.hasKey(RedisCacheConstants.BLACKLIST_TOKEN_PREFIX + "valid-jwt")).thenReturn(false);
        when(jwtService.extractUserId("valid-jwt")).thenReturn("user-1");

        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.setNativeHeader(HttpHeaders.AUTHORIZATION, "Bearer valid-jwt");
        accessor.setLeaveMutable(true);
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

        interceptor.preSend(msg, messageChannel);
        assertThat(accessor.getUser()).isNotNull();
        assertThat(accessor.getUser().getName()).isEqualTo("user-1");

        // Fallback X-Authorization header + resilient when Redis throws
        when(stringRedisTemplate.hasKey(RedisCacheConstants.BLACKLIST_TOKEN_PREFIX + "alt-jwt"))
                .thenThrow(new RuntimeException("Redis hiccup"));
        when(jwtService.extractUserId("alt-jwt")).thenReturn("user-2");

        StompHeaderAccessor altAccessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        altAccessor.setNativeHeader("X-Authorization", "Bearer alt-jwt");
        altAccessor.setLeaveMutable(true);
        Message<byte[]> altMsg = MessageBuilder.createMessage(new byte[0], altAccessor.getMessageHeaders());

        interceptor.preSend(altMsg, messageChannel);
        assertThat(altAccessor.getUser().getName()).isEqualTo("user-2");
    }

    @Test
    @DisplayName("CONNECT rejects missing token, blacklisted token, and invalid JWT")
    void connect_rejectsUnauthenticatedBlacklistedAndInvalid() {
        // Missing token
        StompHeaderAccessor noToken = StompHeaderAccessor.create(StompCommand.CONNECT);
        Message<byte[]> noTokenMsg = MessageBuilder.createMessage(new byte[0], noToken.getMessageHeaders());
        assertThatThrownBy(() -> interceptor.preSend(noTokenMsg, messageChannel))
                .isInstanceOf(AccessDeniedException.class);

        // Blacklisted token
        when(stringRedisTemplate.hasKey(RedisCacheConstants.BLACKLIST_TOKEN_PREFIX + "revoked")).thenReturn(true);
        StompHeaderAccessor revoked = StompHeaderAccessor.create(StompCommand.CONNECT);
        revoked.setNativeHeader(HttpHeaders.AUTHORIZATION, "Bearer revoked");
        Message<byte[]> revokedMsg = MessageBuilder.createMessage(new byte[0], revoked.getMessageHeaders());
        assertThatThrownBy(() -> interceptor.preSend(revokedMsg, messageChannel))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("thu hồi");

        // Invalid JWT
        when(stringRedisTemplate.hasKey(RedisCacheConstants.BLACKLIST_TOKEN_PREFIX + "bad-jwt")).thenReturn(false);
        when(jwtService.extractUserId("bad-jwt")).thenThrow(new RuntimeException("Malformed"));
        StompHeaderAccessor invalid = StompHeaderAccessor.create(StompCommand.CONNECT);
        invalid.setNativeHeader(HttpHeaders.AUTHORIZATION, "Bearer bad-jwt");
        Message<byte[]> invalidMsg = MessageBuilder.createMessage(new byte[0], invalid.getMessageHeaders());
        assertThatThrownBy(() -> interceptor.preSend(invalidMsg, messageChannel))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("không hợp lệ");
    }

    @Test
    @DisplayName("SUBSCRIBE permits own topic and blocks eavesdropping another user's topic")
    void subscribe_enforcesTopicOwnership() {
        // Owner allowed
        StompHeaderAccessor ownSub = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        ownSub.setDestination("/topic/user/user-1/notifications");
        ownSub.setUser(() -> "user-1");
        Message<byte[]> ownMsg = MessageBuilder.createMessage(new byte[0], ownSub.getMessageHeaders());
        assertThat(interceptor.preSend(ownMsg, messageChannel)).isSameAs(ownMsg);

        // Eavesdropper blocked
        StompHeaderAccessor spySub = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        spySub.setDestination("/topic/user/victim-2/notifications");
        spySub.setUser(() -> "attacker-1");
        Message<byte[]> spyMsg = MessageBuilder.createMessage(new byte[0], spySub.getMessageHeaders());
        assertThatThrownBy(() -> interceptor.preSend(spyMsg, messageChannel))
                .isInstanceOf(AccessDeniedException.class);

        // Anonymous blocked
        StompHeaderAccessor anonSub = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        anonSub.setDestination("/topic/user/victim-2/chat");
        Message<byte[]> anonMsg = MessageBuilder.createMessage(new byte[0], anonSub.getMessageHeaders());
        assertThatThrownBy(() -> interceptor.preSend(anonMsg, messageChannel))
                .isInstanceOf(AccessDeniedException.class);
    }
}
