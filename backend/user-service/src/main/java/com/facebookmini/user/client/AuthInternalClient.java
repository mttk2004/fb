package com.facebookmini.user.client;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Duration;

@Component
@Slf4j
public class AuthInternalClient {

    private static final Duration CLIENT_TIMEOUT = Duration.ofSeconds(3);
    private final RestClient restClient;

    public AuthInternalClient(
            @Value("${services.auth-service.url:http://localhost:8081}") String authServiceUrl,
            @Value("${application.security.internal-secret:${INTERNAL_GATEWAY_SECRET:}}") String internalSecret
    ) {
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory();
        requestFactory.setReadTimeout(CLIENT_TIMEOUT);

        this.restClient = RestClient.builder()
                .requestFactory(requestFactory)
                .baseUrl(authServiceUrl)
                .defaultHeader(SecurityConstants.INTERNAL_SECRET_HEADER, internalSecret)
                .build();
    }

    public void updateUserStatus(String userId, boolean active) {
        try {
            restClient.put()
                    .uri(uriBuilder -> uriBuilder
                            .path("/api/v1/auth/internal/users/{userId}/status")
                            .queryParam("active", active)
                            .build(userId))
                    .retrieve()
                    .toBodilessEntity();
            log.info("Đã đồng bộ trạng thái tài khoản sang auth-service: userId={}, active={}", userId, active);
        } catch (Exception e) {
            String traceId = MDC.get("traceId");
            log.error("[TraceId: {}] Lỗi khi đồng bộ trạng thái tài khoản sang auth-service cho userId {}: {}",
                    traceId != null ? traceId : "N/A", userId, e.getMessage());
            throw new BusinessException(ErrorCode.SERVICE_UNAVAILABLE);
        }
    }
}
