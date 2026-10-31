package com.facebookmini.gateway.config;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.security.JwtService;
import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import reactor.core.publisher.Mono;

import java.util.Optional;

@Configuration
public class RateLimiterConfig {

    private static final String USER_KEY_PREFIX = "user:";
    private static final String IP_KEY_PREFIX = "ip:";

    @Bean
    @Primary
    public KeyResolver userKeyResolver(JwtService jwtService) {
        return exchange -> {
            var request = exchange.getRequest();

            // 1. Ưu tiên đọc X-User-Id đã được AuthenticationFilter giải mã và xác thực
            String headerUserId = request.getHeaders().getFirst(SecurityConstants.USER_ID_HEADER);
            if (headerUserId != null && !headerUserId.isBlank()) {
                return Mono.just(USER_KEY_PREFIX + headerUserId);
            }

            // Fallback: trích xuất User ID từ JWT Token nếu chưa có header
            String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
            if (authHeader != null && authHeader.startsWith(SecurityConstants.BEARER_TOKEN_PREFIX)) {
                try {
                    String token = authHeader.substring(SecurityConstants.BEARER_TOKEN_PREFIX.length());
                    String extractedId = jwtService.extractUserId(token);
                    if (extractedId != null && !extractedId.isBlank()) {
                        return Mono.just(USER_KEY_PREFIX + extractedId);
                    }
                } catch (Exception ignored) {
                    // Token không hợp lệ -> fallback về IP
                }
            }

            // 2. Fallback về IP đối với khách vãng lai hoặc chưa có token
            String xForwardedFor = request.getHeaders().getFirst("X-Forwarded-For");
            if (xForwardedFor != null && !xForwardedFor.isBlank()) {
                String clientIp = xForwardedFor.split(",")[0].trim();
                return Mono.just(IP_KEY_PREFIX + clientIp);
            }

            String xRealIp = request.getHeaders().getFirst("X-Real-IP");
            if (xRealIp != null && !xRealIp.isBlank()) {
                return Mono.just(IP_KEY_PREFIX + xRealIp.trim());
            }

            String remoteIp = Optional.ofNullable(request.getRemoteAddress())
                    .map(addr -> addr.getAddress().getHostAddress())
                    .orElse("unknown-ip");

            return Mono.just(IP_KEY_PREFIX + remoteIp);
        };
    }
}
