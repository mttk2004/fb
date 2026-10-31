package com.facebookmini.gateway.exception;

import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.exception.ErrorCode;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.web.reactive.error.ErrorWebExceptionHandler;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;

@Component
@Order(-2)
@RequiredArgsConstructor
@Slf4j
public class GatewayExceptionHandler implements ErrorWebExceptionHandler {

    private final ObjectMapper objectMapper;

    @Override
    public Mono<Void> handle(ServerWebExchange exchange, Throwable ex) {
        ServerHttpResponse response = exchange.getResponse();

        if (response.isCommitted()) {
            return Mono.error(ex);
        }

        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);

        ErrorCode errorCode = ErrorCode.UNCATEGORIZED_EXCEPTION;
        HttpStatus status = HttpStatus.INTERNAL_SERVER_ERROR;

        if (ex instanceof ResponseStatusException rse) {
            HttpStatusCode statusCode = rse.getStatusCode();
            if (statusCode.equals(HttpStatus.TOO_MANY_REQUESTS)) {
                errorCode = ErrorCode.TOO_MANY_REQUESTS;
                status = HttpStatus.TOO_MANY_REQUESTS;
            } else if (statusCode.equals(HttpStatus.SERVICE_UNAVAILABLE)) {
                errorCode = ErrorCode.SERVICE_UNAVAILABLE;
                status = HttpStatus.SERVICE_UNAVAILABLE;
            } else if (statusCode.equals(HttpStatus.UNAUTHORIZED)) {
                errorCode = ErrorCode.UNAUTHORIZED;
                status = HttpStatus.UNAUTHORIZED;
            } else if (statusCode.equals(HttpStatus.FORBIDDEN)) {
                errorCode = ErrorCode.FORBIDDEN;
                status = HttpStatus.FORBIDDEN;
            } else if (statusCode instanceof HttpStatus hs) {
                status = hs;
            }
        }

        response.setStatusCode(status);

        ApiResponse<Void> apiResponse = ApiResponse.error(errorCode.getCode(), errorCode.getMessage());
        String traceId = exchange.getRequest().getHeaders().getFirst("X-Trace-Id");
        if (traceId == null || traceId.isBlank()) {
            traceId = exchange.getRequest().getId();
        }
        apiResponse.setTraceId(traceId);

        byte[] bytes;
        try {
            bytes = objectMapper.writeValueAsBytes(apiResponse);
        } catch (JsonProcessingException e) {
            bytes = ("{\"code\":" + errorCode.getCode() + ",\"message\":\"" + errorCode.getMessage() + "\",\"data\":null}")
                    .getBytes(StandardCharsets.UTF_8);
        }
        response.getHeaders().setContentLength(bytes.length);

        DataBuffer buffer = response.bufferFactory().wrap(bytes);
        return response.writeWith(Mono.just(buffer));
    }
}
