package com.facebookmini.user.client;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.dto.ApiResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Duration;

@Component
@Slf4j
public class PostInternalClient {

    private static final Duration CLIENT_TIMEOUT = Duration.ofSeconds(2);
    private final RestClient restClient;

    public PostInternalClient(
            @Value("${services.post-service.url:http://localhost:8084}") String postServiceUrl,
            @Value("${application.security.internal-secret:${INTERNAL_GATEWAY_SECRET:}}") String internalSecret
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(CLIENT_TIMEOUT);
        requestFactory.setReadTimeout(CLIENT_TIMEOUT);

        this.restClient = RestClient.builder()
                .requestFactory(requestFactory)
                .baseUrl(postServiceUrl)
                .defaultHeader(SecurityConstants.INTERNAL_SECRET_HEADER, internalSecret)
                .build();
    }

    public long getPostCount() {
        try {
            ApiResponse<Long> response = restClient.get()
                    .uri("/api/v1/admin/posts/count")
                    .retrieve()
                    .body(new ParameterizedTypeReference<ApiResponse<Long>>() {});
            return response != null && response.getData() != null ? response.getData() : 0L;
        } catch (Exception e) {
            log.warn("Không thể lấy số lượng bài viết từ post-service: {}", e.getMessage());
            return 0L;
        }
    }
}
