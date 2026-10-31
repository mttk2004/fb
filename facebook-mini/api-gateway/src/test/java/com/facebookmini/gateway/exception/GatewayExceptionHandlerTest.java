package com.facebookmini.gateway.exception;

import com.facebookmini.common.exception.ErrorCode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.ResponseStatusException;
import reactor.test.StepVerifier;

import static org.assertj.core.api.Assertions.assertThat;

class GatewayExceptionHandlerTest {

    private GatewayExceptionHandler exceptionHandler;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        objectMapper.registerModule(new JavaTimeModule());
        exceptionHandler = new GatewayExceptionHandler(objectMapper);
    }

    @Test
    void shouldHandleTooManyRequestsException() {
        MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/auth/login")
                .header("X-Trace-Id", "trace-429")
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        ResponseStatusException ex = new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many requests");

        StepVerifier.create(exceptionHandler.handle(exchange, ex))
                .verifyComplete();

        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(exchange.getResponse().getHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_JSON);

        String body = exchange.getResponse().getBodyAsString().block();
        assertThat(body).isNotNull();
        assertThat(body).contains("\"code\":" + ErrorCode.TOO_MANY_REQUESTS.getCode());
        assertThat(body).contains("\"message\":\"" + ErrorCode.TOO_MANY_REQUESTS.getMessage() + "\"");
        assertThat(body).contains("\"traceId\":\"trace-429\"");
    }

    @Test
    void shouldHandleServiceUnavailableException() {
        MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/posts/feed")
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        ResponseStatusException ex = new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service Down");

        StepVerifier.create(exceptionHandler.handle(exchange, ex))
                .verifyComplete();

        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(exchange.getResponse().getHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_JSON);

        String body = exchange.getResponse().getBodyAsString().block();
        assertThat(body).isNotNull();
        assertThat(body).contains("\"code\":" + ErrorCode.SERVICE_UNAVAILABLE.getCode());
        assertThat(body).contains("\"message\":\"" + ErrorCode.SERVICE_UNAVAILABLE.getMessage() + "\"");
    }
}
