package com.facebookmini.search.client;

import com.facebookmini.common.constant.SecurityConstants;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

class SearchFriendshipClientTest {

    @Test
    @DisplayName("search FriendshipClient skips HTTP for null/blank userId, forwards X-Internal-Secret & X-User-Id, fails open on 500")
    void getBlockedUserIds_headersAndFailOpen() throws Exception {
        AtomicReference<String> seenSecret = new AtomicReference<>();
        AtomicReference<String> seenUser = new AtomicReference<>();
        AtomicReference<Integer> statusCode = new AtomicReference<>(200);
        AtomicReference<String> body = new AtomicReference<>("{\"code\":200,\"data\":[\"u-b1\",\"u-b2\"]}");

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/friends/blocks/ids", ex -> {
            seenSecret.set(ex.getRequestHeaders().getFirst(SecurityConstants.INTERNAL_SECRET_HEADER));
            seenUser.set(ex.getRequestHeaders().getFirst(SecurityConstants.USER_ID_HEADER));
            byte[] bytes = body.get().getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().set("Content-Type", "application/json");
            ex.sendResponseHeaders(statusCode.get(), bytes.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        try {
            FriendshipClient client = new FriendshipClient("http://127.0.0.1:" + server.getAddress().getPort(), "sec-search");

            assertThat(client.getBlockedUserIds(null)).isEmpty();
            assertThat(client.getBlockedUserIds("   ")).isEmpty();

            Set<String> blocked = client.getBlockedUserIds("u-viewer");
            assertThat(blocked).containsExactlyInAnyOrder("u-b1", "u-b2");
            assertThat(seenSecret.get()).isEqualTo("sec-search");
            assertThat(seenUser.get()).isEqualTo("u-viewer");

            body.set("{\"code\":200,\"data\":null}");
            assertThat(client.getBlockedUserIds("u-viewer")).isEmpty();

            statusCode.set(500);
            body.set("{\"code\":1001}");
            assertThat(client.getBlockedUserIds("u-viewer")).isEmpty(); // fail-open
        } finally {
            server.stop(0);
        }
    }
}
