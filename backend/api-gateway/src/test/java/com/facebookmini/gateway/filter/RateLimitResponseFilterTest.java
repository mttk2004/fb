package com.facebookmini.gateway.filter;

import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.exception.ErrorCode;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

class RateLimitResponseFilterTest {

    private RateLimitResponseFilter rateLimitResponseFilter;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        objectMapper.registerModule(new JavaTimeModule());
        rateLimitResponseFilter = new RateLimitResponseFilter(objectMapper);
    }

    @Test
    void shouldFormatRateLimitedResponseWithUnifiedApiResponse() {
        MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/posts")
                .header("X-Trace-Id", "test-trace-123")
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        GatewayFilterChain chain = ex -> {
            ex.getResponse().setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
            return ex.getResponse().setComplete();
        };

        StepVerifier.create(rateLimitResponseFilter.filter(exchange, chain))
                .verifyComplete();

        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(exchange.getResponse().getHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_JSON);

        // Verify response body
        byte[] bodyBytes = exchange.getResponse().getBodyAsString().block().getBytes(StandardCharsets.UTF_8);
        String body = exchange.getResponse().getBodyAsString().block();
        assertThat(body).isNotNull();
        assertThat(body).contains("\"code\":" + ErrorCode.TOO_MANY_REQUESTS.getCode());
        assertThat(body).contains("\"message\":\"" + ErrorCode.TOO_MANY_REQUESTS.getMessage() + "\"");
        assertThat(body).contains("\"traceId\":\"test-trace-123\"");
    }

    @Test
    void shouldPassThroughWhenNotRateLimited() {
        MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/posts").build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        GatewayFilterChain chain = ex -> {
            ex.getResponse().setStatusCode(HttpStatus.OK);
            return ex.getResponse().setComplete();
        };

        StepVerifier.create(rateLimitResponseFilter.filter(exchange, chain))
                .verifyComplete();

        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.OK);
    }
}
