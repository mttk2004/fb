package com.facebookmini.user.client;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InternalClientsResilienceTest {

    @Test
    @DisplayName("user FriendshipClient blocks BLOCKED_BY_TARGET/MUTUAL, keeps BLOCKED_BY_ME accessible, and fails open on 500")
    void userFriendshipClient_policyAndFailOpen() throws Exception {
        AtomicReference<String> seenSecret = new AtomicReference<>();
        AtomicReference<String> seenUser = new AtomicReference<>();
        AtomicReference<Integer> status = new AtomicReference<>(200);
        AtomicReference<String> body = new AtomicReference<>();

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/friends/status/", ex -> {
            seenSecret.set(ex.getRequestHeaders().getFirst(SecurityConstants.INTERNAL_SECRET_HEADER));
            seenUser.set(ex.getRequestHeaders().getFirst(SecurityConstants.USER_ID_HEADER));
            byte[] bytes = body.get().getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().set("Content-Type", "application/json");
            ex.sendResponseHeaders(status.get(), bytes.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        try {
            FriendshipClient client = new FriendshipClient("http://127.0.0.1:" + server.getAddress().getPort(), "sec-user");

            assertThat(client.isBlocked(null, "u-2")).isFalse();
            assertThat(client.isBlocked("u-1", "u-1")).isFalse();

            body.set("{\"code\":200,\"data\":{\"targetUserId\":\"u-2\",\"status\":\"BLOCKED_BY_TARGET\"}}");
            assertThat(client.isBlocked("u-1", "u-2")).isTrue();
            assertThat(seenSecret.get()).isEqualTo("sec-user");
            assertThat(seenUser.get()).isEqualTo("u-1");

            body.set("{\"code\":200,\"data\":{\"targetUserId\":\"u-2\",\"status\":\"BLOCKED_MUTUAL\"}}");
            assertThat(client.isBlocked("u-1", "u-2")).isTrue();

            // Caller who initiated block can still view profile to click Unblock
            body.set("{\"code\":200,\"data\":{\"targetUserId\":\"u-2\",\"status\":\"BLOCKED_BY_ME\"}}");
            assertThat(client.isBlocked("u-1", "u-2")).isFalse();

            status.set(500);
            body.set("{\"code\":1001}");
            assertThat(client.isBlocked("u-1", "u-2")).isFalse(); // fail-open
        } finally {
            server.stop(0);
        }
    }

    @Test
    @DisplayName("AuthInternalClient sends PUT with X-Internal-Secret and fails CLOSED (SERVICE_UNAVAILABLE) on error")
    void authInternalClient_headersAndFailClosed() throws Exception {
        AtomicReference<String> seenMethod = new AtomicReference<>();
        AtomicReference<String> seenUri = new AtomicReference<>();
        AtomicReference<String> seenSecret = new AtomicReference<>();
        AtomicReference<Integer> status = new AtomicReference<>(200);

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/auth/internal/users/", ex -> {
            seenMethod.set(ex.getRequestMethod());
            seenUri.set(ex.getRequestURI().toString());
            seenSecret.set(ex.getRequestHeaders().getFirst(SecurityConstants.INTERNAL_SECRET_HEADER));
            byte[] bytes = "{\"code\":200}".getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().set("Content-Type", "application/json");
            ex.sendResponseHeaders(status.get(), bytes.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        try {
            AuthInternalClient client = new AuthInternalClient("http://127.0.0.1:" + server.getAddress().getPort(), "sec-auth");
            client.updateUserStatus("u-42", false);

            assertThat(seenMethod.get()).isEqualTo("PUT");
            assertThat(seenUri.get()).isEqualTo("/api/v1/auth/internal/users/u-42/status?active=false");
            assertThat(seenSecret.get()).isEqualTo("sec-auth");

            status.set(500);
            assertThatThrownBy(() -> client.updateUserStatus("u-42", false))
                    .isInstanceOf(BusinessException.class)
                    .extracting(e -> ((BusinessException) e).getErrorCode())
                    .isEqualTo(ErrorCode.SERVICE_UNAVAILABLE);
        } finally {
            server.stop(0);
        }
    }

    @Test
    @DisplayName("PostInternalClient forwards X-Internal-Secret, returns post count, and falls back to 0 on error")
    void postInternalClient_headersAndFallback() throws Exception {
        AtomicReference<String> seenSecret = new AtomicReference<>();
        AtomicReference<Integer> status = new AtomicReference<>(200);
        AtomicReference<String> body = new AtomicReference<>("{\"code\":200,\"data\":42}");

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/admin/posts/count", ex -> {
            seenSecret.set(ex.getRequestHeaders().getFirst(SecurityConstants.INTERNAL_SECRET_HEADER));
            byte[] bytes = body.get().getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().set("Content-Type", "application/json");
            ex.sendResponseHeaders(status.get(), bytes.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        try {
            PostInternalClient client = new PostInternalClient("http://127.0.0.1:" + server.getAddress().getPort(), "sec-post");
            assertThat(client.getPostCount()).isEqualTo(42L);
            assertThat(seenSecret.get()).isEqualTo("sec-post");

            body.set("{\"code\":200,\"data\":null}");
            assertThat(client.getPostCount()).isZero();

            status.set(503);
            assertThat(client.getPostCount()).isZero();
        } finally {
            server.stop(0);
        }
    }
}
