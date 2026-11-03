package com.facebookmini.common.interceptor;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InternalSecurityInterceptorTest {

    private static final String SECRET = "test-secret-key-12345";

    @Test
    @DisplayName("preHandle returns true when interceptor is disabled")
    void preHandle_disabled() {
        InternalSecurityInterceptor interceptor = new InternalSecurityInterceptor(SECRET, false);
        MockHttpServletRequest request = new MockHttpServletRequest();
        MockHttpServletResponse response = new MockHttpServletResponse();

        boolean result = interceptor.preHandle(request, response, new Object());
        assertThat(result).isTrue();
    }

    @Test
    @DisplayName("preHandle allows OPTIONS preflight request")
    void preHandle_optionsMethod() {
        InternalSecurityInterceptor interceptor = new InternalSecurityInterceptor(SECRET, true);
        MockHttpServletRequest request = new MockHttpServletRequest("OPTIONS", "/api/v1/test");
        MockHttpServletResponse response = new MockHttpServletResponse();

        boolean result = interceptor.preHandle(request, response, new Object());
        assertThat(result).isTrue();
    }

    @Test
    @DisplayName("preHandle returns true when secret matches")
    void preHandle_validSecret() {
        InternalSecurityInterceptor interceptor = new InternalSecurityInterceptor(SECRET, true);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/test");
        request.addHeader(SecurityConstants.INTERNAL_SECRET_HEADER, SECRET);
        MockHttpServletResponse response = new MockHttpServletResponse();

        boolean result = interceptor.preHandle(request, response, new Object());
        assertThat(result).isTrue();
    }

    @Test
    @DisplayName("preHandle throws ACCESS_DENIED_DIRECT_CALL when secret does not match")
    void preHandle_invalidSecret() {
        InternalSecurityInterceptor interceptor = new InternalSecurityInterceptor(SECRET, true);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/test");
        request.addHeader(SecurityConstants.INTERNAL_SECRET_HEADER, "wrong-secret");
        MockHttpServletResponse response = new MockHttpServletResponse();

        assertThatThrownBy(() -> interceptor.preHandle(request, response, new Object()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.ACCESS_DENIED_DIRECT_CALL));
    }

    @Test
    @DisplayName("preHandle throws ACCESS_DENIED_DIRECT_CALL when header is missing")
    void preHandle_missingHeader() {
        InternalSecurityInterceptor interceptor = new InternalSecurityInterceptor(SECRET, true);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/test");
        MockHttpServletResponse response = new MockHttpServletResponse();

        assertThatThrownBy(() -> interceptor.preHandle(request, response, new Object()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.ACCESS_DENIED_DIRECT_CALL));
    }
}
