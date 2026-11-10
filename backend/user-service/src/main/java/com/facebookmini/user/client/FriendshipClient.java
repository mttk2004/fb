package com.facebookmini.user.client;

import com.facebookmini.common.constant.FriendshipRelationConstants;
import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.dto.ApiResponse;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Duration;

@Component
@Slf4j
public class FriendshipClient {

    private static final Duration CLIENT_TIMEOUT = Duration.ofSeconds(2);

    private final RestClient restClient;

    public record FriendshipStatusDto(String targetUserId, String status) {}

    public FriendshipClient(
            @Value("${services.friendship-service.url:http://localhost:8083}") String friendshipServiceUrl,
            @Value("${application.security.internal-secret:${INTERNAL_GATEWAY_SECRET:}}") String internalSecret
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
     * Kiểm tra xem 2 người dùng có tồn tại mối quan hệ Chặn (Block) hay không.
     * Trả về true nếu một trong hai người đã chặn người kia.
     */
    public boolean isBlocked(String currentUserId, String targetUserId) {
        if (currentUserId == null || targetUserId == null || currentUserId.equals(targetUserId)) {
            return false;
        }
        try {
            var response = restClient.get()
                    .uri("/api/v1/friends/status/{targetUserId}", targetUserId)
                    .header(SecurityConstants.USER_ID_HEADER, currentUserId)
                    .retrieve()
                    .body(new ParameterizedTypeReference<ApiResponse<FriendshipStatusDto>>() {});

            if (response != null && response.getData() != null) {
                String status = response.getData().status();
                // Chỉ chặn truy cập nếu đối phương đã chủ động chặn người xem (BLOCKED_BY_TARGET hoặc BLOCKED_MUTUAL).
                // Nếu chính người xem đã chặn đối phương (BLOCKED_BY_ME), vẫn cho phép trả về hồ sơ
                // để người xem có thể truy cập trang cá nhân và bấm "Bỏ chặn".
                return FriendshipRelationConstants.BLOCKED_BY_TARGET.equals(status)
                        || FriendshipRelationConstants.BLOCKED_MUTUAL.equals(status);
            }
        } catch (Exception e) {
            String traceId = MDC.get("traceId");
            log.warn("[TraceId: {}] Fallback Fail-Open: Không thể kiểm tra quan hệ chặn từ friendship-service cho (userId={}, targetId={}): {}",
                    traceId != null ? traceId : "N/A", currentUserId, targetUserId, e.getMessage());
        }
        return false;
    }
}
