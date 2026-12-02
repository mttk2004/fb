package com.facebookmini.notification.config;


import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.security.JwtService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

import java.security.Principal;

@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
@Slf4j
@Order(Ordered.HIGHEST_PRECEDENCE + 99)
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final JwtService jwtService;
    private final StringRedisTemplate stringRedisTemplate;

    @Value("${application.cors.allowed-origins:http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000,http://127.0.0.1:5173}")
    private String[] allowedOriginPatterns;

    private static final String BLACKLIST_TOKEN_PREFIX = RedisCacheConstants.BLACKLIST_TOKEN_PREFIX;
    private static final String WS_USER_TOPIC_PREFIX = "/topic/user/";
    private static final String X_AUTH_HEADER = "X-Authorization";

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // 1. Native WebSocket thuần (cho Mobile Apps, Postman, test tools và trình duyệt hiện đại)
        registry.addEndpoint("/ws/notifications")
                .setAllowedOriginPatterns(allowedOriginPatterns);

        // 2. SockJS fallback (cho Web browser cũ hoặc môi trường proxy chặn WebSockets thuần)
        registry.addEndpoint("/ws/notifications")
                .setAllowedOriginPatterns(allowedOriginPatterns)
                .withSockJS();
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // Tiền tố cho các kênh mà Frontend ĐĂNG KÝ NGHE (Subscribe)
        registry.enableSimpleBroker("/topic", "/queue");

        // Tiền tố cho các request mà Frontend GỬI LÊN server (nếu có)
        registry.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(
                        message,
                        StompHeaderAccessor.class
                );

                if (accessor == null) {
                    return message;
                }

                // 1. XÁC THỰC KHI CONNECT (Authentication)
                if (StompCommand.CONNECT.equals(accessor.getCommand())) {
                    String authHeader = accessor.getFirstNativeHeader(HttpHeaders.AUTHORIZATION);
                    if (authHeader == null || !authHeader.startsWith(SecurityConstants.BEARER_TOKEN_PREFIX)) {
                        authHeader = accessor.getFirstNativeHeader(X_AUTH_HEADER);
                    }
                    if (authHeader == null || !authHeader.startsWith(SecurityConstants.BEARER_TOKEN_PREFIX)) {
                        log.warn("WebSocket kết nối thất bại: Không tìm thấy Token!");
                        throw new AccessDeniedException("Yêu cầu chưa được xác thực");
                    }

                    String token = authHeader.substring(SecurityConstants.BEARER_TOKEN_PREFIX.length());

                    // 1.1. Kiểm tra Token Blacklist trên Redis (nếu người dùng đã đăng xuất)
                    try {
                        Boolean isBlacklisted = stringRedisTemplate.hasKey(BLACKLIST_TOKEN_PREFIX + token);
                        if (Boolean.TRUE.equals(isBlacklisted)) {
                            log.warn("WebSocket kết nối thất bại: Token đã bị thu hồi trong Blacklist!");
                            throw new AccessDeniedException("Phiên đăng nhập đã bị thu hồi");
                        }
                    } catch (AccessDeniedException e) {
                        throw e;
                    } catch (Exception e) {
                        log.error("Lỗi khi kiểm tra token blacklist trên Redis cho WebSocket: {}", e.getMessage());
                    }

                    // 1.2. Giải mã JWT và trích xuất danh tính người dùng
                    try {
                        String userId = jwtService.extractUserId(token);

                        // Gán danh tính người dùng vào phiên kết nối WebSocket
                        Principal principal = () -> userId;
                        accessor.setUser(principal);
                        log.info("WebSocket xác thực thành công cho userId: {}", userId);
                    } catch (Exception e) {
                        log.warn("Token WebSocket không hợp lệ: {}", e.getMessage());
                        throw new AccessDeniedException("Token không hợp lệ");
                    }
                }

                // 2. PHÂN QUYỀN KHI SUBSCRIBE (Topic Authorization)
                if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
                    String destination = accessor.getDestination();
                    Principal user = accessor.getUser();

                    if (destination != null && destination.startsWith(WS_USER_TOPIC_PREFIX)) {
                        // Kênh có định dạng: /topic/user/{targetUserId}/notifications
                        String[] parts = destination.split("/");
                        if (parts.length >= 4) {
                            String targetUserId = parts[3];

                            // Chặn nếu kẻ gian cố tình subscribe vào topic của người khác
                            if (user == null || !user.getName().equals(targetUserId)) {
                                log.warn("CẢNH BÁO: User {} cố tình nghe lén kênh của User {}!",
                                        user != null ? user.getName() : "Anonymous", targetUserId);
                                throw new AccessDeniedException("Bạn không có quyền nghe lén thông báo này!");
                            }
                        }
                    }
                }

                return message;
            }
        });
    }
}
