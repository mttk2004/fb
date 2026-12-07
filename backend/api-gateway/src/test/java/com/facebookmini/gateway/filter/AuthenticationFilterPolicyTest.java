package com.facebookmini.gateway.filter;

import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.security.JwtService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.test.util.ReflectionTestUtils;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthenticationFilterPolicyTest {

    private static final String INTERNAL_SECRET = "gateway-internal-secret";

    @Mock
    private JwtService jwtService;

    @Mock
    private ReactiveStringRedisTemplate redisTemplate;

    private ObjectMapper objectMapper;
    private AuthenticationFilter filter;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        filter = new AuthenticationFilter(jwtService, objectMapper, redisTemplate);
        ReflectionTestUtils.setField(filter, "internalSecret", INTERNAL_SECRET);
    }

    private void stubValidToken(String token, String userId, String role, boolean checkRedis) {
        Claims claims = mock(Claims.class);
        when(claims.getSubject()).thenReturn(userId);
        when(claims.get("role", String.class)).thenReturn(role);
        when(jwtService.extractAllClaims(token)).thenReturn(claims);
        if (checkRedis) {
            when(redisTemplate.hasKey(RedisCacheConstants.BLACKLIST_TOKEN_PREFIX + token))
                    .thenReturn(Mono.just(false));
            when(redisTemplate.hasKey(RedisCacheConstants.LOCKED_USER_PREFIX + userId))
                    .thenReturn(Mono.just(false));
        }
    }

    // ==========================================
    // P0: BLOCK INTERNAL ENDPOINTS VIA GATEWAY
    // ==========================================

    @Test
    @DisplayName("P0: Unauthenticated call to /api/v1/auth/internal/users/{id}/status must be rejected with 403 FORBIDDEN")
    void shouldRejectUnauthenticatedInternalAuthEndpoint() {
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.put("/api/v1/auth/internal/users/usr-1/status?active=false").build()
        );
        AtomicBoolean chainCalled = new AtomicBoolean(false);

        StepVerifier.create(filter.filter(exchange, ex -> {
            chainCalled.set(true);
            return Mono.empty();
        })).verifyComplete();

        assertThat(chainCalled.get()).isFalse();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        verifyNoInteractions(jwtService, redisTemplate);
    }

    @Test
    @DisplayName("P0: Double-slash /api/v1/auth//internal/... bypass attempt must be rejected with 403 FORBIDDEN")
    void shouldRejectDoubleSlashInternalAuthEndpoint() {
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.put("/api/v1/auth//internal/users/usr-1/status?active=false").build()
        );
        AtomicBoolean chainCalled = new AtomicBoolean(false);

        StepVerifier.create(filter.filter(exchange, ex -> {
            chainCalled.set(true);
            return Mono.empty();
        })).verifyComplete();

        assertThat(chainCalled.get()).isFalse();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        verifyNoInteractions(jwtService, redisTemplate);
    }

    @Test
    @DisplayName("P0: Even authenticated ROLE_ADMIN cannot invoke /api/v1/auth/internal/** via Gateway")
    void shouldRejectInternalEndpointEvenWithAdminBearerToken() {
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.put("/api/v1/auth/internal/users/usr-1/status?active=false")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-jwt")
                        .build()
        );
        AtomicBoolean chainCalled = new AtomicBoolean(false);

        StepVerifier.create(filter.filter(exchange, ex -> {
            chainCalled.set(true);
            return Mono.empty();
        })).verifyComplete();

        assertThat(chainCalled.get()).isFalse();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        verifyNoInteractions(jwtService, redisTemplate);
    }

    @Test
    @DisplayName("P0: Any /api/v1/{service}/internal/** is rejected, while username 'internal' remains accessible")
    void shouldRejectGenericServiceInternalPathButAllowUsernameNamedInternal() {
        MockServerWebExchange internalExchange = MockServerWebExchange.from(
                MockServerHttpRequest.post("/api/v1/users/internal/sync").build()
        );
        AtomicBoolean internalChainCalled = new AtomicBoolean(false);

        StepVerifier.create(filter.filter(internalExchange, ex -> {
            internalChainCalled.set(true);
            return Mono.empty();
        })).verifyComplete();

        assertThat(internalChainCalled.get()).isFalse();
        assertThat(internalExchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        MockServerWebExchange usernameExchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/users/username/internal").build()
        );
        AtomicBoolean publicChainCalled = new AtomicBoolean(false);

        StepVerifier.create(filter.filter(usernameExchange, ex -> {
            publicChainCalled.set(true);
            return Mono.empty();
        })).verifyComplete();

        assertThat(publicChainCalled.get()).isTrue();
    }

    // ==========================================
    // P1: SERVER-SIDE ADMIN READ-ONLY POLICY
    // ==========================================

    @ParameterizedTest
    @CsvSource({
            "POST, /api/v1/posts",
            "PUT, /api/v1/posts/post-1",
            "DELETE, /api/v1/posts/post-1",
            "POST, /api/v1/posts/post-1/likes",
            "DELETE, /api/v1/posts/post-1/likes",
            "POST, /api/v1/posts/post-1/comments",
            "PUT, /api/v1/posts/post-1/comments/c-1",
            "DELETE, /api/v1/posts/post-1/comments/c-1",
            "POST, /api/v1/posts/post-1/comments/c-1/likes",
            "POST, /api/v1/friends/requests/usr-2",
            "POST, /api/v1/friends/requests/usr-2/accept",
            "DELETE, /api/v1/friends/usr-2",
            "POST, /api/v1/friends/blocks/usr-2",
            "POST, /api/v1/chats/usr-2/messages",
            "PATCH, /api/v1/chats/usr-2/read",
            "DELETE, /api/v1/chats/usr-2",
            "POST, /api/v1/payments/create",
            "POST, /api/v1/payments/mock-success"
    })
    @DisplayName("P1: ROLE_ADMIN must be forbidden from mutating social or payment endpoints")
    void shouldRejectAdminSocialAndPaymentMutations(String httpMethod, String path) {
        stubValidToken("admin-token", "admin-system-id", "ROLE_ADMIN", false);

        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.method(HttpMethod.valueOf(httpMethod), path)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-token")
                        .build()
        );
        AtomicBoolean chainCalled = new AtomicBoolean(false);

        StepVerifier.create(filter.filter(exchange, ex -> {
            chainCalled.set(true);
            return Mono.empty();
        })).verifyComplete();

        assertThat(chainCalled.get()).isFalse();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        verifyNoInteractions(redisTemplate);
    }

    @ParameterizedTest
    @CsvSource({
            "GET, /api/v1/posts/feed",
            "GET, /api/v1/posts/post-1/comments",
            "GET, /api/v1/friends/usr-2",
            "GET, /api/v1/admin/users",
            "PATCH, /api/v1/admin/users/usr-2/status",
            "DELETE, /api/v1/admin/posts/post-1",
            "DELETE, /api/v1/admin/posts/post-1/comments/c-1",
            "PUT, /api/v1/auth/password",
            "POST, /api/v1/users/batch"
    })
    @DisplayName("P1: ROLE_ADMIN must remain allowed on GET read-only routes, /api/v1/admin/**, password change, and batch lookup")
    void shouldAllowAdminReadOnlyAndModerationRoutes(String httpMethod, String path) {
        stubValidToken("admin-token", "admin-system-id", "ROLE_ADMIN", true);

        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.method(HttpMethod.valueOf(httpMethod), path)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-token")
                        .build()
        );
        AtomicReference<HttpHeaders> forwarded = new AtomicReference<>();

        StepVerifier.create(filter.filter(exchange, ex -> {
            forwarded.set(ex.getRequest().getHeaders());
            return Mono.empty();
        })).verifyComplete();

        assertThat(forwarded.get()).isNotNull();
        assertThat(forwarded.get().getFirst(SecurityConstants.USER_ID_HEADER)).isEqualTo("admin-system-id");
        assertThat(forwarded.get().getFirst(SecurityConstants.USER_ROLE_HEADER)).isEqualTo("ROLE_ADMIN");
        assertThat(forwarded.get().getFirst(SecurityConstants.INTERNAL_SECRET_HEADER)).isEqualTo(INTERNAL_SECRET);
    }

    @Test
    @DisplayName("P1: ROLE_USER can perform social mutations like POST /api/v1/posts/{id}/likes")
    void shouldAllowRegularUserSocialMutation() {
        stubValidToken("user-token", "usr-100", "ROLE_USER", true);

        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.post("/api/v1/posts/post-1/likes")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer user-token")
                        .build()
        );
        AtomicReference<HttpHeaders> forwarded = new AtomicReference<>();

        StepVerifier.create(filter.filter(exchange, ex -> {
            forwarded.set(ex.getRequest().getHeaders());
            return Mono.empty();
        })).verifyComplete();

        assertThat(forwarded.get()).isNotNull();
        assertThat(forwarded.get().getFirst(SecurityConstants.USER_ID_HEADER)).isEqualTo("usr-100");
        assertThat(forwarded.get().getFirst(SecurityConstants.USER_ROLE_HEADER)).isEqualTo("ROLE_USER");
    }

    // ==========================================
    // RBAC & ZERO-TRUST HEADER SPOOFING
    // ==========================================

    @Test
    @DisplayName("RBAC: ROLE_USER and tokens with blank role claim are rejected on /api/v1/admin/**")
    void shouldRejectNonAdminOnAdminRoutesAndDefaultBlankRoleToUser() {
        stubValidToken("user-token", "usr-200", "   ", false);

        MockServerWebExchange adminExchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/admin/stats")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer user-token")
                        .build()
        );
        StepVerifier.create(filter.filter(adminExchange, ex -> Mono.empty())).verifyComplete();
        assertThat(adminExchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Verify blank role defaults to ROLE_USER on normal route
        stubValidToken("user-token-2", "usr-201", null, true);
        MockServerWebExchange normalExchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer user-token-2")
                        .build()
        );
        AtomicReference<String> forwardedRole = new AtomicReference<>();
        StepVerifier.create(filter.filter(normalExchange, ex -> {
            forwardedRole.set(ex.getRequest().getHeaders().getFirst(SecurityConstants.USER_ROLE_HEADER));
            return Mono.empty();
        })).verifyComplete();
        assertThat(forwardedRole.get()).isEqualTo("ROLE_USER");
    }

    @Test
    @DisplayName("Zero-Trust: Spoofed X-User-Id, X-User-Role, and X-Internal-Secret headers from client are stripped")
    void shouldStripSpoofedSecurityHeadersOnPublicAndAuthenticatedRequests() {
        MockServerWebExchange publicExchange = MockServerWebExchange.from(
                MockServerHttpRequest.post("/api/v1/auth/login")
                        .header(SecurityConstants.USER_ID_HEADER, "admin-system-id")
                        .header(SecurityConstants.USER_ROLE_HEADER, "ROLE_ADMIN")
                        .header(SecurityConstants.INTERNAL_SECRET_HEADER, "fake-secret")
                        .build()
        );
        AtomicReference<HttpHeaders> publicForwarded = new AtomicReference<>();
        StepVerifier.create(filter.filter(publicExchange, ex -> {
            publicForwarded.set(ex.getRequest().getHeaders());
            return Mono.empty();
        })).verifyComplete();

        assertThat(publicForwarded.get().getFirst(SecurityConstants.USER_ID_HEADER)).isNull();
        assertThat(publicForwarded.get().getFirst(SecurityConstants.USER_ROLE_HEADER)).isNull();
        assertThat(publicForwarded.get().getFirst(SecurityConstants.INTERNAL_SECRET_HEADER)).isEqualTo(INTERNAL_SECRET);
    }

    // ==========================================
    // P2: OPTIONAL-AUTH BOUNDARY ENFORCEMENT
    // ==========================================

    @ParameterizedTest
    @ValueSource(strings = {
            "/api/v1/friends/blocks",
            "/api/v1/friends/blocks/ids",
            "/api/v1/friends/requests",
            "/api/v1/friends/requests/pending",
            "/api/v1/friends/suggestions",
            "/api/v1/friends/status",
            "/api/v1/friends/status/usr-2",
            "/api/v1/users/me",
            "/api/v1/users/me/posts",
            "/api/v1/posts/feed",
            "/api/v1/posts/feed/cursor",
            "/api/v1/auth/password/info"
    })
    @DisplayName("P2: Sensitive single/multi-segment GET paths must require authentication (401)")
    void shouldRequireAuthOnSensitivePrivatePaths(String path) {
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get(path).build()
        );
        AtomicBoolean chainCalled = new AtomicBoolean(false);

        StepVerifier.create(filter.filter(exchange, ex -> {
            chainCalled.set(true);
            return Mono.empty();
        })).verifyComplete();

        assertThat(chainCalled.get()).isFalse();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    // ==========================================
    // REDIS BLACKLIST, LOCKED ACCOUNT & FAIL-OPEN
    // ==========================================

    @Test
    @DisplayName("Blacklisted access token is rejected with 401 on protected endpoint, allowed on /logout")
    void shouldHandleBlacklistedTokenOnProtectedAndLogoutPaths() {
        Claims claims = mock(Claims.class);
        when(claims.getSubject()).thenReturn("usr-1");
        when(claims.get("role", String.class)).thenReturn("ROLE_USER");
        when(jwtService.extractAllClaims("revoked-jwt")).thenReturn(claims);
        when(redisTemplate.hasKey(RedisCacheConstants.BLACKLIST_TOKEN_PREFIX + "revoked-jwt"))
                .thenReturn(Mono.just(true));

        MockServerWebExchange protectedEx = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer revoked-jwt")
                        .build()
        );
        StepVerifier.create(filter.filter(protectedEx, ex -> Mono.empty())).verifyComplete();
        assertThat(protectedEx.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        MockServerWebExchange logoutEx = MockServerWebExchange.from(
                MockServerHttpRequest.post("/api/v1/auth/logout")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer revoked-jwt")
                        .build()
        );
        AtomicBoolean logoutProceeded = new AtomicBoolean(false);
        StepVerifier.create(filter.filter(logoutEx, ex -> {
            logoutProceeded.set(true);
            assertThat(ex.getRequest().getHeaders().getFirst(SecurityConstants.USER_ID_HEADER)).isNull();
            return Mono.empty();
        })).verifyComplete();
        assertThat(logoutProceeded.get()).isTrue();
    }

    @Test
    @DisplayName("Valid JWT for admin-locked user in Redis is rejected with 403 ACCOUNT_LOCKED")
    void shouldRejectLockedUserInRedis() {
        Claims claims = mock(Claims.class);
        when(claims.getSubject()).thenReturn("usr-locked");
        when(claims.get("role", String.class)).thenReturn("ROLE_USER");
        when(jwtService.extractAllClaims("valid-jwt")).thenReturn(claims);
        when(redisTemplate.hasKey(RedisCacheConstants.BLACKLIST_TOKEN_PREFIX + "valid-jwt"))
                .thenReturn(Mono.just(false));
        when(redisTemplate.hasKey(RedisCacheConstants.LOCKED_USER_PREFIX + "usr-locked"))
                .thenReturn(Mono.just(true));

        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/posts/feed")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer valid-jwt")
                        .build()
        );
        StepVerifier.create(filter.filter(exchange, ex -> Mono.empty())).verifyComplete();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(ErrorCode.ACCOUNT_LOCKED.getHttpStatus());
    }

    @Test
    @DisplayName("Redis error during blacklist/lock check degrades gracefully (fail-open) and forwards valid JWT")
    void shouldFailOpenWhenRedisErrors() {
        Claims claims = mock(Claims.class);
        when(claims.getSubject()).thenReturn("usr-1");
        when(claims.get("role", String.class)).thenReturn("ROLE_USER");
        when(jwtService.extractAllClaims("valid-jwt")).thenReturn(claims);
        when(redisTemplate.hasKey(RedisCacheConstants.BLACKLIST_TOKEN_PREFIX + "valid-jwt"))
                .thenReturn(Mono.error(new RuntimeException("Redis down")));
        when(redisTemplate.hasKey(RedisCacheConstants.LOCKED_USER_PREFIX + "usr-1"))
                .thenReturn(Mono.error(new RuntimeException("Redis down")));

        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/posts/feed")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer valid-jwt")
                        .build()
        );
        AtomicReference<String> forwardedUser = new AtomicReference<>();
        StepVerifier.create(filter.filter(exchange, ex -> {
            forwardedUser.set(ex.getRequest().getHeaders().getFirst(SecurityConstants.USER_ID_HEADER));
            return Mono.empty();
        })).verifyComplete();

        assertThat(forwardedUser.get()).isEqualTo("usr-1");
    }

    // ==========================================
    // EXPIRED & INVALID JWT HANDLING
    // ==========================================

    @Test
    @DisplayName("Expired JWT returns 401 TOKEN_EXPIRED on protected path, passes as guest on optional-auth")
    void shouldHandleExpiredJwtOnProtectedAndOptionalAuthPaths() {
        Claims claims = mock(Claims.class);
        when(jwtService.extractAllClaims("expired-jwt"))
                .thenThrow(new ExpiredJwtException(null, claims, "Token expired"));

        MockServerWebExchange protectedEx = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer expired-jwt")
                        .build()
        );
        StepVerifier.create(filter.filter(protectedEx, ex -> Mono.empty())).verifyComplete();
        assertThat(protectedEx.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        MockServerWebExchange optionalEx = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/posts/post-1")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer expired-jwt")
                        .build()
        );
        AtomicBoolean optionalPassed = new AtomicBoolean(false);
        StepVerifier.create(filter.filter(optionalEx, ex -> {
            optionalPassed.set(true);
            assertThat(ex.getRequest().getHeaders().getFirst(SecurityConstants.USER_ID_HEADER)).isNull();
            return Mono.empty();
        })).verifyComplete();
        assertThat(optionalPassed.get()).isTrue();
    }

    @Test
    @DisplayName("Expired JWT on /logout extracts X-User-Id when subject present, omits when blank")
    void shouldExtractUserIdFromExpiredJwtOnLogout() {
        Claims validSubClaims = mock(Claims.class);
        when(validSubClaims.getSubject()).thenReturn("usr-expired");
        when(jwtService.extractAllClaims("expired-with-sub"))
                .thenThrow(new ExpiredJwtException(null, validSubClaims, "expired"));

        MockServerWebExchange ex1 = MockServerWebExchange.from(
                MockServerHttpRequest.post("/api/v1/auth/logout")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer expired-with-sub")
                        .build()
        );
        AtomicReference<String> user1 = new AtomicReference<>();
        StepVerifier.create(filter.filter(ex1, ex -> {
            user1.set(ex.getRequest().getHeaders().getFirst(SecurityConstants.USER_ID_HEADER));
            return Mono.empty();
        })).verifyComplete();
        assertThat(user1.get()).isEqualTo("usr-expired");

        Claims blankSubClaims = mock(Claims.class);
        when(blankSubClaims.getSubject()).thenReturn("  ");
        when(jwtService.extractAllClaims("expired-blank-sub"))
                .thenThrow(new ExpiredJwtException(null, blankSubClaims, "expired"));

        MockServerWebExchange ex2 = MockServerWebExchange.from(
                MockServerHttpRequest.post("/api/v1/auth/logout")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer expired-blank-sub")
                        .build()
        );
        AtomicReference<String> user2 = new AtomicReference<>("unset");
        StepVerifier.create(filter.filter(ex2, ex -> {
            user2.set(ex.getRequest().getHeaders().getFirst(SecurityConstants.USER_ID_HEADER));
            return Mono.empty();
        })).verifyComplete();
        assertThat(user2.get()).isNull();
    }

    @Test
    @DisplayName("Malformed JWT returns 401 on protected path, passes without X-User-Id on optional-auth and logout")
    void shouldHandleInvalidJwtGracefully() {
        when(jwtService.extractAllClaims("bad-jwt")).thenThrow(new RuntimeException("Bad signature"));

        MockServerWebExchange protectedEx = MockServerWebExchange.from(
                MockServerHttpRequest.post("/api/v1/posts")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer bad-jwt")
                        .build()
        );
        StepVerifier.create(filter.filter(protectedEx, ex -> Mono.empty())).verifyComplete();
        assertThat(protectedEx.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        MockServerWebExchange searchEx = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/search/posts?q=java")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer bad-jwt")
                        .build()
        );
        AtomicBoolean searchPassed = new AtomicBoolean(false);
        StepVerifier.create(filter.filter(searchEx, ex -> {
            searchPassed.set(true);
            assertThat(ex.getRequest().getHeaders().getFirst(SecurityConstants.USER_ID_HEADER)).isNull();
            return Mono.empty();
        })).verifyComplete();
        assertThat(searchPassed.get()).isTrue();
    }

    @Test
    @DisplayName("OPTIONS preflight, VNPay callback, actuator, WebSocket pass through; order is -100; JSON error fallback works")
    void shouldAllowStrictPublicRoutesAndFallbackOnSerializationFailure() throws Exception {
        assertThat(filter.getOrder()).isEqualTo(-100);

        for (MockServerHttpRequest req : new MockServerHttpRequest[]{
                MockServerHttpRequest.options("/api/v1/posts").build(),
                MockServerHttpRequest.get("/api/v1/payments/vnpay/callback?vnp_ResponseCode=00").build(),
                MockServerHttpRequest.get("/ws/notifications/info").build(),
                MockServerHttpRequest.get("/actuator/health").build()
        }) {
            MockServerWebExchange ex = MockServerWebExchange.from(req);
            AtomicBoolean passed = new AtomicBoolean(false);
            StepVerifier.create(filter.filter(ex, chainEx -> {
                passed.set(true);
                return Mono.empty();
            })).verifyComplete();
            assertThat(passed.get()).as("Route should be strict public: " + req.getURI()).isTrue();
        }

        ObjectMapper brokenMapper = mock(ObjectMapper.class);
        when(brokenMapper.writeValueAsBytes(any())).thenThrow(new JsonProcessingException("boom") {});
        AuthenticationFilter brokenFilter = new AuthenticationFilter(jwtService, brokenMapper, redisTemplate);
        ReflectionTestUtils.setField(brokenFilter, "internalSecret", INTERNAL_SECRET);

        MockServerWebExchange errEx = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Basic invalid-scheme")
                        .build()
        );
        StepVerifier.create(brokenFilter.filter(errEx, ex -> Mono.empty())).verifyComplete();
        assertThat(errEx.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        String body = errEx.getResponse().getBodyAsString().block();
        assertThat(body).contains("1001");
    }
}
