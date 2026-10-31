package com.facebookmini.search.client;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.dto.ApiResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.Collections;
import java.util.Set;

@Component
@Slf4j
public class FriendshipClient {

    private static final Duration CLIENT_TIMEOUT = Duration.ofSeconds(2);

    private final RestClient restClient;

    public FriendshipClient(
            @Value("${services.friendship-service.url:http://localhost:8083}") String friendshipServiceUrl,
            @Value("${application.security.internal-secret:${INTERNAL_GATEWAY_SECRET:fb-mini-internal-secret-token-key-2026-very-secure}}") String internalSecret
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(CLIENT_TIMEOUT);
        requestFactory.setReadTimeout(CLIENT_TIMEOUT);

        this.restClient = RestClient.builder()
                .requestFactory(requestFactory)
                .baseUrl(friendshipServiceUrl)
                .defaultHeader(SecurityConstants.INTERNAL_SECRET_HEADER, internalSecret)
                .build();
    }

    /**
     * Lấy toàn bộ danh sách ID của người dùng có quan hệ Chặn (Block) với currentUserId
     * (bao gồm cả người bị currentUserId chặn và người đã chặn currentUserId).
     */
    public Set<String> getBlockedUserIds(String currentUserId) {
        if (currentUserId == null || currentUserId.isBlank()) {
            return Collections.emptySet();
        }
        try {
            var response = restClient.get()
                    .uri("/api/v1/friends/blocks/ids")
                    .header(SecurityConstants.USER_ID_HEADER, currentUserId)
                    .retrieve()
                    .body(new ParameterizedTypeReference<ApiResponse<Set<String>>>() {});

            if (response != null && response.getData() != null) {
                return response.getData();
            }
        } catch (Exception e) {
            log.warn("Không thể lấy danh sách người dùng bị chặn từ friendship-service cho userId={}: {}",
                    currentUserId, e.getMessage());
        }
        return Collections.emptySet();
    }
}
