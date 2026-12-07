package com.facebookmini.gateway.filter;

import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.security.JwtService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Claims;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import jakarta.annotation.PostConstruct;

@Component
@RequiredArgsConstructor
@Slf4j
public class AuthenticationFilter implements GlobalFilter, Ordered {

    private static final String BLACKLIST_TOKEN_PREFIX = RedisCacheConstants.BLACKLIST_TOKEN_PREFIX;
    private static final AntPathMatcher PATH_MATCHER = new AntPathMatcher();

    private final JwtService jwtService;
    private final ObjectMapper objectMapper;
    private final ReactiveStringRedisTemplate redisTemplate;

    @Value("${application.security.internal-secret:${INTERNAL_GATEWAY_SECRET:}}")
    private String internalSecret;

    @PostConstruct
    public void validateInternalSecret() {
        if (internalSecret == null || internalSecret.isBlank()) {
            throw new IllegalStateException(
                    "Lỗi bảo mật nghiêm trọng: Biến môi trường INTERNAL_GATEWAY_SECRET (hoặc thuộc tính application.security.internal-secret) chưa được cấu hình cho API Gateway. " +
                    "Gateway từ chối khởi động để tránh rủi ro an ninh!"
            );
        }
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String path = request.getURI().getPath();
        String normalizedPath = path.replaceAll("/+", "/");
        HttpMethod method = request.getMethod();

        // 0. Chặn tuyệt đối mọi endpoint nội bộ (/internal/**) đi từ bên ngoài qua API Gateway
        // (giao tiếp nội bộ phải gọi trực tiếp giữa các microservice trong mạng riêng kèm X-Internal-Secret)
        if (isInternalOnlyPath(normalizedPath)) {
            log.warn("Từ chối truy cập endpoint nội bộ qua API Gateway: {} {}", method, path);
            return onError(exchange, ErrorCode.FORBIDDEN);
        }

        // 1. Chống Header Spoofing: Xóa sạch header do client bên ngoài tự ý gửi lên
        ServerHttpRequest.Builder requestBuilder = request.mutate()
                .headers(httpHeaders -> {
                    httpHeaders.remove(SecurityConstants.USER_ID_HEADER);
                    httpHeaders.remove(SecurityConstants.USER_ROLE_HEADER);
                    httpHeaders.remove(SecurityConstants.INTERNAL_SECRET_HEADER);
                });

        // 2. Defense-in-Depth: Đính kèm Shared Internal Secret để downstream microservices nhận diện request hợp lệ từ Gateway
        requestBuilder.header(SecurityConstants.INTERNAL_SECRET_HEADER, internalSecret);

        // 2. Nhóm STRICT_PUBLIC: Bỏ qua xác thực cho Preflight OPTIONS, API Auth công khai, và WebSocket Handshake
        // WebSocket Handshake được xác thực token trong STOMP CONNECT frame bởi WebSocketConfig
        boolean isProtectedAuthPath = PATH_MATCHER.match("/api/v1/auth/password", normalizedPath)
                || PATH_MATCHER.match("/api/v1/auth/password/**", normalizedPath)
                || PATH_MATCHER.match("/api/v1/auth/logout", normalizedPath)
                || PATH_MATCHER.match("/api/v1/auth/logout/**", normalizedPath);

        boolean isPublicPaymentPath = PATH_MATCHER.match("/api/v1/payments/vnpay/callback", normalizedPath)
                || PATH_MATCHER.match("/api/v1/payments/vnpay/callback/**", normalizedPath);

        if (HttpMethod.OPTIONS.equals(method)
                || (normalizedPath.startsWith("/api/v1/auth") && !isProtectedAuthPath)
                || isPublicPaymentPath
                || normalizedPath.startsWith("/ws/notifications")
                || normalizedPath.startsWith("/actuator")) {
            return chain.filter(exchange.mutate().request(requestBuilder.build()).build());
        }

        boolean isOptionalAuth = isOptionalAuthPath(normalizedPath, method);
        boolean isLogoutPath = PATH_MATCHER.match("/api/v1/auth/logout", normalizedPath)
                || PATH_MATCHER.match("/api/v1/auth/logout/**", normalizedPath);

        // 3. Trích xuất Authorization Header
        String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith(SecurityConstants.BEARER_TOKEN_PREFIX)) {
            if (isOptionalAuth || isLogoutPath) {
                // Cho phép khách vãng lai hoặc luồng logout bằng Refresh Token (không có Access Token) đi tiếp
                log.debug("Cho phép request không có Bearer token đi tiếp: {} {}", method, path);
                return chain.filter(exchange.mutate().request(requestBuilder.build()).build());
            }
            log.warn("Không tìm thấy Token hoặc sai định dạng: {} {}", method, path);
            return onError(exchange, ErrorCode.UNAUTHORIZED);
        }

        String token = authHeader.substring(SecurityConstants.BEARER_TOKEN_PREFIX.length()); // Cắt chữ "Bearer "
        try {
            // Tối ưu: Parse và verify chữ ký duy nhất 1 lần (tiết kiệm CPU)
            Claims claims = jwtService.extractAllClaims(token);
            String userId = claims.getSubject();
            String tokenRole = claims.get("role", String.class);
            final String role = (tokenRole != null && !tokenRole.isBlank()) ? tokenRole : "ROLE_USER";

            // Kiểm tra phân quyền RBAC: Chỉ tài khoản có vai trò ROLE_ADMIN mới được gọi /api/v1/admin/**
            if (normalizedPath.startsWith("/api/v1/admin")) {
                if (!"ROLE_ADMIN".equals(role)) {
                    log.warn("Từ chối truy cập API Admin: userId={} không có quyền ROLE_ADMIN (role={}) trên {}", userId, role, path);
                    return onError(exchange, ErrorCode.FORBIDDEN);
                }
            }

            // Chính sách Read-Only cho Admin: Chặn ROLE_ADMIN thực hiện thao tác ghi xã hội/thanh toán
            // (Admin duyệt nội dung bằng GET và kiểm duyệt thông qua /api/v1/admin/**)
            if ("ROLE_ADMIN".equals(role) && isAdminReadOnlySocialMutation(normalizedPath, method)) {
                log.warn("Từ chối thao tác ghi xã hội/thanh toán từ tài khoản quản trị: userId={} trên {} {}", userId, method, path);
                return onError(exchange, ErrorCode.FORBIDDEN);
            }

            // Kiểm tra token có nằm trong Redis Blacklist không (do đã đăng xuất)
            return redisTemplate.hasKey(BLACKLIST_TOKEN_PREFIX + token)
                    .defaultIfEmpty(false)
                    .onErrorResume(e -> {
                        log.error("Lỗi khi kiểm tra token blacklist trên Redis: {}", e.getMessage());
                        return Mono.just(false);
                    })
                    .flatMap(isBlacklisted -> {
                        if (Boolean.TRUE.equals(isBlacklisted)) {
                            if (isLogoutPath) {
                                log.debug("Access token đã bị thu hồi trong Blacklist trước đó, vẫn cho qua luồng logout để thu hồi refresh token: {} {}", method, path);
                                return chain.filter(exchange.mutate().request(requestBuilder.build()).build());
                            }
                            log.warn("Access token đã bị thu hồi trong Blacklist: {} {}", method, path);
                            return onError(exchange, ErrorCode.UNAUTHORIZED);
                        }

                        // 2. Kiểm tra tài khoản có bị khóa bởi Quản trị viên không (user:locked:{userId})
                        return redisTemplate.hasKey(RedisCacheConstants.LOCKED_USER_PREFIX + userId)
                                .defaultIfEmpty(false)
                                .onErrorResume(e -> Mono.just(false))
                                .flatMap(isLocked -> {
                                    if (Boolean.TRUE.equals(isLocked)) {
                                        log.warn("Từ chối truy cập: Tài khoản userId={} đã bị khóa bởi quản trị viên trên {} {}", userId, method, path);
                                        return onError(exchange, ErrorCode.ACCOUNT_LOCKED);
                                    }

                                    ServerHttpRequest modifiedRequest = requestBuilder
                                            .header(SecurityConstants.USER_ID_HEADER, userId)
                                            .header(SecurityConstants.USER_ROLE_HEADER, role)
                                            .build();

                                    log.debug("Xác thực thành công cho userId: {} (role: {}) trên endpoint: {}", userId, role, path);
                                    return chain.filter(exchange.mutate().request(modifiedRequest).build());
                                });
                    });
        } catch (io.jsonwebtoken.ExpiredJwtException e) {
            if (isOptionalAuth) {
                log.warn("Token hết hạn trên endpoint optional-auth ({}), cho qua như khách vãng lai", path);
                return chain.filter(exchange.mutate().request(requestBuilder.build()).build());
            }

            // Trường hợp đặc biệt: Cho phép trích xuất userId từ token hết hạn (nhưng chữ ký hợp lệ) khi gọi logout
            // để downstream auth-service có thể xác minh quyền sở hữu và thu hồi refresh token thành công.
            if (isLogoutPath) {
                String userId = e.getClaims().getSubject();
                if (userId != null && !userId.isBlank()) {
                    log.debug("Access token hết hạn khi gọi logout, trích xuất userId {} từ claims để tiếp tục thu hồi refresh token", userId);
                    ServerHttpRequest modifiedRequest = requestBuilder
                            .header(SecurityConstants.USER_ID_HEADER, userId)
                            .build();
                    return chain.filter(exchange.mutate().request(modifiedRequest).build());
                }
                return chain.filter(exchange.mutate().request(requestBuilder.build()).build());
            }

            log.warn("Access token đã hết hạn: {}", e.getMessage());
            return onError(exchange, ErrorCode.TOKEN_EXPIRED);
        } catch (Exception e) {
            if (isOptionalAuth || isLogoutPath) {
                log.warn("Token không hợp lệ trên endpoint optional-auth/logout ({}), cho qua mà không có X-User-Id", path);
                return chain.filter(exchange.mutate().request(requestBuilder.build()).build());
            }
            log.warn("Token không hợp lệ: {}", e.getMessage());
            return onError(exchange, ErrorCode.INVALID_TOKEN);
        }
    }

    /**
     * Kiểm tra xem request có thuộc nhóm OPTIONAL_AUTH hay không.
     * Đối với các endpoint này:
     * - Nếu có token hợp lệ -> giải mã gán X-User-Id (để downstream biết người đang xem là ai).
     * - Nếu không có token (hoặc token rác/hết hạn) -> cho phép đi tiếp dưới tư cách khách vãng lai (X-User-Id = null).
     */
    private boolean isOptionalAuthPath(String path, HttpMethod method) {
        if (!HttpMethod.GET.equals(method)) {
            return false;
        }

        // Bảng tin cá nhân và thông tin cá nhân của chính mình bắt buộc phải đăng nhập
        if (PATH_MATCHER.match("/api/v1/posts/feed", path)
                || PATH_MATCHER.match("/api/v1/posts/feed/**", path)
                || PATH_MATCHER.match("/api/v1/users/me", path)
                || PATH_MATCHER.match("/api/v1/users/me/**", path)
                || PATH_MATCHER.match("/api/v1/friends/count", path)
                || PATH_MATCHER.match("/api/v1/friends/requests", path)
                || PATH_MATCHER.match("/api/v1/friends/requests/**", path)
                || PATH_MATCHER.match("/api/v1/friends/blocks", path)
                || PATH_MATCHER.match("/api/v1/friends/blocks/**", path)
                || PATH_MATCHER.match("/api/v1/friends/suggestions", path)
                || PATH_MATCHER.match("/api/v1/friends/suggestions/**", path)
                || PATH_MATCHER.match("/api/v1/friends/status", path)
                || PATH_MATCHER.match("/api/v1/friends/status/**", path)) {
            return false;
        }

        return PATH_MATCHER.match("/api/v1/posts/*", path)
                || PATH_MATCHER.match("/api/v1/posts/*/comments", path)
                || PATH_MATCHER.match("/api/v1/posts/*/comments/*/replies", path)
                || PATH_MATCHER.match("/api/v1/posts/*/likes", path)
                || PATH_MATCHER.match("/api/v1/posts/*/likes/count", path)
                || PATH_MATCHER.match("/api/v1/posts/*/comments/count", path)
                || PATH_MATCHER.match("/api/v1/posts/*/comments/*/likes", path)
                || PATH_MATCHER.match("/api/v1/posts/*/comments/*/likes/count", path)
                || PATH_MATCHER.match("/api/v1/users/*/posts", path)
                || PATH_MATCHER.match("/api/v1/search/**", path)
                || PATH_MATCHER.match("/api/v1/users/*", path)
                || PATH_MATCHER.match("/api/v1/users/username/*", path)
                || PATH_MATCHER.match("/api/v1/friends/*", path)
                || PATH_MATCHER.match("/api/v1/friends/*/count", path);
    }

    private boolean isInternalOnlyPath(String path) {
        return PATH_MATCHER.match("/api/v1/auth/internal", path)
                || PATH_MATCHER.match("/api/v1/*/internal/**", path);
    }

    private boolean isAdminReadOnlySocialMutation(String path, HttpMethod method) {
        if (method == null
                || HttpMethod.GET.equals(method)
                || HttpMethod.HEAD.equals(method)
                || HttpMethod.OPTIONS.equals(method)) {
            return false;
        }

        return PATH_MATCHER.match("/api/v1/posts", path)
                || PATH_MATCHER.match("/api/v1/posts/**", path)
                || PATH_MATCHER.match("/api/v1/friends", path)
                || PATH_MATCHER.match("/api/v1/friends/**", path)
                || PATH_MATCHER.match("/api/v1/chats", path)
                || PATH_MATCHER.match("/api/v1/chats/**", path)
                || PATH_MATCHER.match("/api/v1/payments", path)
                || PATH_MATCHER.match("/api/v1/payments/**", path);
    }

    /**
     * Trả về JSON đồng nhất với cấu trúc ApiResponse của toàn hệ thống
     */
    private Mono<Void> onError(ServerWebExchange exchange, ErrorCode errorCode) {
        ServerHttpResponse response = exchange.getResponse();
        response.setStatusCode(errorCode.getHttpStatus());
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);

        var apiResponse = ApiResponse.error(errorCode.getCode(), errorCode.getMessage());

        byte[] bytes;
        try {
            bytes = objectMapper.writeValueAsBytes(apiResponse);
        } catch (JsonProcessingException e) {
            bytes = "{\"code\":1001,\"message\":\"Đã có lỗi xảy ra\",\"data\":null}"
                    .getBytes(StandardCharsets.UTF_8);
        }

        DataBuffer buffer = response.bufferFactory().wrap(bytes);
        return response.writeWith(Mono.just(buffer));
    }

    // Đảm bảo Filter này chạy với độ ưu tiên cao nhất trong chuỗi Gateway
    @Override
    public int getOrder() {
        return -100;
    }
}
