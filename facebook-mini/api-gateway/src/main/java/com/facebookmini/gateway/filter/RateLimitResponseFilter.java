package com.facebookmini.gateway.filter;

import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.exception.ErrorCode;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.http.server.reactive.ServerHttpResponseDecorator;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;

@Component
@RequiredArgsConstructor
@Slf4j
public class RateLimitResponseFilter implements GlobalFilter, Ordered {

    private final ObjectMapper objectMapper;

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpResponse originalResponse = exchange.getResponse();

        ServerHttpResponseDecorator decoratedResponse = new ServerHttpResponseDecorator(originalResponse) {
            @Override
            public Mono<Void> setComplete() {
                if (getStatusCode() == HttpStatus.TOO_MANY_REQUESTS) {
                    getHeaders().setContentType(MediaType.APPLICATION_JSON);

                    ApiResponse<Void> apiResponse = ApiResponse.error(
                            ErrorCode.TOO_MANY_REQUESTS.getCode(),
                            ErrorCode.TOO_MANY_REQUESTS.getMessage()
                    );
                    String traceId = exchange.getRequest().getHeaders().getFirst("X-Trace-Id");
                    if (traceId == null || traceId.isBlank()) {
                        traceId = exchange.getRequest().getId();
                    }
                    apiResponse.setTraceId(traceId);

                    byte[] bytes;
                    try {
                        bytes = objectMapper.writeValueAsBytes(apiResponse);
                    } catch (JsonProcessingException e) {
                        bytes = ("{\"code\":" + ErrorCode.TOO_MANY_REQUESTS.getCode()
                                + ",\"message\":\"" + ErrorCode.TOO_MANY_REQUESTS.getMessage() + "\",\"data\":null}")
                                .getBytes(StandardCharsets.UTF_8);
                    }
                    getHeaders().setContentLength(bytes.length);

                    DataBuffer buffer = bufferFactory().wrap(bytes);
                    return writeWith(Mono.just(buffer));
                }
                return super.setComplete();
            }
        };

        return chain.filter(exchange.mutate().response(decoratedResponse).build());
    }

    @Override
    public int getOrder() {
        return -90; // Chạy sau AuthenticationFilter (-100) và trước Route Filters
    }
}
