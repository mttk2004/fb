package com.facebookmini.gateway.filter;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.security.JwtService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.test.util.ReflectionTestUtils;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class AuthenticationFilterTest {

    @Mock
    private JwtService jwtService;

    @Mock
    private ReactiveStringRedisTemplate redisTemplate;

    private AuthenticationFilter authenticationFilter;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        authenticationFilter = new AuthenticationFilter(jwtService, objectMapper, redisTemplate);
        ReflectionTestUtils.setField(authenticationFilter, "internalSecret", "test-internal-secret");
    }

    @Test
    void shouldAllowLogoutWithoutAuthorizationHeader() {
        MockServerHttpRequest request = MockServerHttpRequest.post("/api/v1/auth/logout")
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        GatewayFilterChain chain = ex -> {
            // Verify internal secret was added
            assertThat(ex.getRequest().getHeaders().getFirst(SecurityConstants.INTERNAL_SECRET_HEADER))
                    .isEqualTo("test-internal-secret");
            // Verify no user id header attached since no token was provided
            assertThat(ex.getRequest().getHeaders().getFirst(SecurityConstants.USER_ID_HEADER))
                    .isNull();
            return Mono.empty();
        };

        StepVerifier.create(authenticationFilter.filter(exchange, chain))
                .verifyComplete();

        verifyNoInteractions(jwtService);
    }

    @Test
    void shouldAllowPublicProfileByUsernameWithoutAuthorizationHeader() {
        MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/users/username/john_doe")
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        GatewayFilterChain chain = ex -> {
            assertThat(ex.getRequest().getHeaders().getFirst(SecurityConstants.INTERNAL_SECRET_HEADER))
                    .isEqualTo("test-internal-secret");
            assertThat(ex.getRequest().getHeaders().getFirst(SecurityConstants.USER_ID_HEADER))
                    .isNull();
            return Mono.empty();
        };

        StepVerifier.create(authenticationFilter.filter(exchange, chain))
                .verifyComplete();

        verifyNoInteractions(jwtService);
    }

    @Test
    void shouldAllowPublicFriendsListWithoutAuthorizationHeader() {
        MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/friends/user-123")
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        GatewayFilterChain chain = ex -> {
            assertThat(ex.getRequest().getHeaders().getFirst(SecurityConstants.INTERNAL_SECRET_HEADER))
                    .isEqualTo("test-internal-secret");
            assertThat(ex.getRequest().getHeaders().getFirst(SecurityConstants.USER_ID_HEADER))
                    .isNull();
            return Mono.empty();
        };

        StepVerifier.create(authenticationFilter.filter(exchange, chain))
                .verifyComplete();

        verifyNoInteractions(jwtService);
    }

    @Test
    void shouldAllowPublicFriendsCountWithoutAuthorizationHeader() {
        MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/friends/user-123/count")
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        GatewayFilterChain chain = ex -> {
            assertThat(ex.getRequest().getHeaders().getFirst(SecurityConstants.INTERNAL_SECRET_HEADER))
                    .isEqualTo("test-internal-secret");
            assertThat(ex.getRequest().getHeaders().getFirst(SecurityConstants.USER_ID_HEADER))
                    .isNull();
            return Mono.empty();
        };

        StepVerifier.create(authenticationFilter.filter(exchange, chain))
                .verifyComplete();

        verifyNoInteractions(jwtService);
    }

    @Test
    void shouldRejectMyFriendsCountWithoutAuthorizationHeader() {
        MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/friends/count")
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        GatewayFilterChain chain = ex -> Mono.empty();

        StepVerifier.create(authenticationFilter.filter(exchange, chain))
                .verifyComplete();

        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void shouldRejectProtectedEndpointWithoutAuthorizationHeader() {
        MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/posts/feed")
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        GatewayFilterChain chain = ex -> Mono.empty();

        StepVerifier.create(authenticationFilter.filter(exchange, chain))
                .verifyComplete();

        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void validateInternalSecret_shouldThrowException_whenSecretIsBlankOrNull() {
        ReflectionTestUtils.setField(authenticationFilter, "internalSecret", "");
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> authenticationFilter.validateInternalSecret())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("INTERNAL_GATEWAY_SECRET");

        ReflectionTestUtils.setField(authenticationFilter, "internalSecret", null);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> authenticationFilter.validateInternalSecret())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("INTERNAL_GATEWAY_SECRET");
    }

    @Test
    void validateInternalSecret_shouldPass_whenSecretIsConfigured() {
        ReflectionTestUtils.setField(authenticationFilter, "internalSecret", "valid-secret-key");
        org.assertj.core.api.Assertions.assertThatCode(() -> authenticationFilter.validateInternalSecret())
                .doesNotThrowAnyException();
    }
}
