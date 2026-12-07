package com.facebookmini.gateway.config;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.security.JwtService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;

import java.net.InetSocketAddress;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RateLimiterConfigTest {

    @Mock
    private JwtService jwtService;

    private final RateLimiterConfig config = new RateLimiterConfig();

    @Test
    @DisplayName("userKeyResolver prefers X-User-Id header, then Bearer JWT, then IP fallbacks")
    void userKeyResolver_priorityChain() {
        KeyResolver resolver = config.userKeyResolver(jwtService);

        // 1. X-User-Id header takes top priority
        MockServerWebExchange exHeader = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/posts")
                        .header(SecurityConstants.USER_ID_HEADER, "u-123")
                        .build()
        );
        assertThat(resolver.resolve(exHeader).block()).isEqualTo("user:u-123");

        // 2. Fallback to Bearer JWT when X-User-Id is absent
        when(jwtService.extractUserId("good-token")).thenReturn("u-jwt");
        MockServerWebExchange exJwt = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/posts")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer good-token")
                        .build()
        );
        assertThat(resolver.resolve(exJwt).block()).isEqualTo("user:u-jwt");

        // 3. Invalid JWT falls back to X-Forwarded-For first IP
        when(jwtService.extractUserId("bad-token")).thenThrow(new RuntimeException("invalid"));
        MockServerWebExchange exXff = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/auth/login")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer bad-token")
                        .header("X-Forwarded-For", "203.0.113.9, 10.0.0.2")
                        .build()
        );
        assertThat(resolver.resolve(exXff).block()).isEqualTo("ip:203.0.113.9");

        // 4. Fallback to X-Real-IP
        MockServerWebExchange exRealIp = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/auth/login")
                        .header("X-Real-IP", "198.51.100.4")
                        .build()
        );
        assertThat(resolver.resolve(exRealIp).block()).isEqualTo("ip:198.51.100.4");

        // 5. Fallback to remoteAddress
        MockServerWebExchange exRemote = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/auth/login")
                        .remoteAddress(new InetSocketAddress("127.0.0.1", 8080))
                        .build()
        );
        assertThat(resolver.resolve(exRemote).block()).isEqualTo("ip:127.0.0.1");

        // 6. Unknown IP fallback when remoteAddress is null
        MockServerWebExchange exUnknown = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/auth/login").build()
        );
        assertThat(resolver.resolve(exUnknown).block()).isEqualTo("ip:unknown-ip");
    }
}
