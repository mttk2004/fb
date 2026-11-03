package com.facebookmini.common.interceptor;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Interceptor kiểm tra Shared Internal Secret Key giữa API Gateway và các microservice nội bộ.
 * Thực thi nguyên tắc Zero Trust / Defense-in-Depth để triệt tiêu lỗ hổng Header Spoofing (giả mạo X-User-Id).
 */
@Slf4j
public class InternalSecurityInterceptor implements HandlerInterceptor {

    private final String expectedSecret;
    private final boolean enabled;

    public InternalSecurityInterceptor(String expectedSecret, boolean enabled) {
        this.expectedSecret = expectedSecret;
        this.enabled = enabled;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!enabled) {
            return true;
        }

        // Bỏ qua Preflight OPTIONS
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }

        String incomingSecret = request.getHeader(SecurityConstants.INTERNAL_SECRET_HEADER);
        if (expectedSecret != null && !expectedSecret.isBlank() && incomingSecret != null
                && MessageDigest.isEqual(
                        expectedSecret.getBytes(StandardCharsets.UTF_8),
                        incomingSecret.getBytes(StandardCharsets.UTF_8))) {
            return true;
        }

        log.warn("Cảnh báo an ninh: Phát hiện truy cập trực tiếp bypass API Gateway hoặc sai Internal Secret! URI={}, RemoteAddr={}",
                request.getRequestURI(), request.getRemoteAddr());
        throw new BusinessException(ErrorCode.ACCESS_DENIED_DIRECT_CALL);
    }
}
