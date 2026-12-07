package com.facebookmini.post.client;

import com.facebookmini.common.constant.SecurityConstants;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

class FriendshipClientTest {

    @Test
    @DisplayName("post FriendshipClient forwards X-Internal-Secret & X-User-Id, blocks all block statuses, fails open on 500")
    void isBlocked_headersStatusesAndFailOpen() throws Exception {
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
            FriendshipClient client = new FriendshipClient("http://127.0.0.1:" + server.getAddress().getPort(), "sec-post-fr");

            assertThat(client.isBlocked(null, "u-2")).isFalse();
            assertThat(client.isBlocked("u-1", null)).isFalse();
            assertThat(client.isBlocked("u-1", "u-1")).isFalse();

            for (String blockedStatus : new String[]{"BLOCKED_BY_ME", "BLOCKED_BY_TARGET", "BLOCKED_MUTUAL"}) {
                body.set("{\"code\":200,\"data\":{\"targetUserId\":\"u-2\",\"status\":\"" + blockedStatus + "\"}}");
                assertThat(client.isBlocked("u-1", "u-2")).as(blockedStatus).isTrue();
            }
            assertThat(seenSecret.get()).isEqualTo("sec-post-fr");
            assertThat(seenUser.get()).isEqualTo("u-1");

            body.set("{\"code\":200,\"data\":{\"targetUserId\":\"u-2\",\"status\":\"FRIENDS\"}}");
            assertThat(client.isBlocked("u-1", "u-2")).isFalse();

            status.set(500);
            body.set("{\"code\":1001}");
            assertThat(client.isBlocked("u-1", "u-2")).isFalse(); // fail-open
        } finally {
            server.stop(0);
        }
    }
}
