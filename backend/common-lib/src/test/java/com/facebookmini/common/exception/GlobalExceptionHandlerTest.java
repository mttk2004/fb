package com.facebookmini.common.exception;

import com.facebookmini.common.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Path;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.BindingResult;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class GlobalExceptionHandlerTest {

    private GlobalExceptionHandler handler;
    private HttpServletRequest request;

    @BeforeEach
    void setUp() {
        handler = new GlobalExceptionHandler();
        request = mock(HttpServletRequest.class);
        MDC.clear();
    }

    @AfterEach
    void tearDown() {
        MDC.clear();
    }

    @Test
    void handleBusinessException_usesMdcTraceIdAndErrorCodeStatus() {
        MDC.put("traceId", "trace-mdc-123");
        BusinessException ex = new BusinessException(ErrorCode.POST_NOT_FOUND);

        ResponseEntity<ApiResponse<Void>> res = handler.handleBusinessException(ex, request);

        assertThat(res.getStatusCode()).isEqualTo(ErrorCode.POST_NOT_FOUND.getHttpStatus());
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().getCode()).isEqualTo(ErrorCode.POST_NOT_FOUND.getCode());
        assertThat(res.getBody().getTraceId()).isEqualTo("trace-mdc-123");
    }

    @Test
    void handleValidationException_mapsFieldErrorsAndUsesHeaderTraceId() {
        when(request.getHeader("X-Trace-Id")).thenReturn("header-trace-456");

        BindingResult bindingResult = mock(BindingResult.class);
        when(bindingResult.getFieldErrors()).thenReturn(List.of(
                new FieldError("req", "email", "Email không hợp lệ"),
                new FieldError("req", "password", "Mật khẩu quá ngắn")
        ));
        MethodArgumentNotValidException ex = mock(MethodArgumentNotValidException.class);
        when(ex.getBindingResult()).thenReturn(bindingResult);

        ResponseEntity<ApiResponse<Void>> res = handler.handleValidationException(ex, request);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().getErrors()).hasSize(2);
        assertThat(res.getBody().getErrors().get(0).getField()).isEqualTo("email");
        assertThat(res.getBody().getTraceId()).isEqualTo("header-trace-456");
    }

    @Test
    void handleConstraintViolation_mapsViolationsAndUsesRequestIdHeader() {
        when(request.getHeader("X-Request-Id")).thenReturn("req-id-789");

        @SuppressWarnings("unchecked")
        ConstraintViolation<Object> violation = mock(ConstraintViolation.class);
        Path path = mock(Path.class);
        when(path.toString()).thenReturn("size");
        when(violation.getPropertyPath()).thenReturn(path);
        when(violation.getMessage()).thenReturn("must be >= 1");

        ConstraintViolationException ex = new ConstraintViolationException("Invalid params", Set.of(violation));

        ResponseEntity<ApiResponse<Void>> res = handler.handleConstraintViolation(ex, request);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().getErrors()).hasSize(1);
        assertThat(res.getBody().getTraceId()).isEqualTo("req-id-789");
    }

    @Test
    void handleTypeMismatch_returnsBadRequestWithParameterName() {
        MethodArgumentTypeMismatchException ex = mock(MethodArgumentTypeMismatchException.class);
        when(ex.getName()).thenReturn("page");
        when(ex.getValue()).thenReturn("abc");

        ResponseEntity<ApiResponse<Void>> res = handler.handleTypeMismatch(ex, request);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().getMessage()).contains("page");
        assertThat(res.getBody().getTraceId()).isNotBlank();
    }

    @Test
    void handleHttpMessageNotReadable_returnsBadRequest() {
        HttpMessageNotReadableException ex = mock(HttpMessageNotReadableException.class);
        when(ex.getMessage()).thenReturn("JSON parse error");

        ResponseEntity<ApiResponse<Void>> res = handler.handleHttpMessageNotReadable(ex, request);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().getCode()).isEqualTo(ErrorCode.INVALID_REQUEST_BODY.getCode());
    }

    @Test
    void handleMissingParams_returnsBadRequest() {
        MissingServletRequestParameterException ex = new MissingServletRequestParameterException("q", "String");

        ResponseEntity<ApiResponse<Void>> res = handler.handleMissingParams(ex, request);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().getMessage()).contains("q");
    }

    @Test
    void handleMethodNotAllowed_returns405() {
        HttpRequestMethodNotSupportedException ex = new HttpRequestMethodNotSupportedException("PATCH");

        ResponseEntity<ApiResponse<Void>> res = handler.handleMethodNotAllowed(ex, request);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.METHOD_NOT_ALLOWED);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().getMessage()).contains("PATCH");
    }

    @Test
    void handleMaxSize_returns413PayloadTooLarge() {
        MaxUploadSizeExceededException ex = new MaxUploadSizeExceededException(50_000_000L);

        ResponseEntity<ApiResponse<Void>> res = handler.handleMaxSize(ex, request);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().getCode()).isEqualTo(ErrorCode.FILE_TOO_LARGE.getCode());
    }

    @Test
    void handleGeneralException_returns500WithFallbackUuidTraceId() {
        RuntimeException ex = new RuntimeException("Unexpected crash");

        ResponseEntity<ApiResponse<Void>> res = handler.handleGeneralException(ex, request);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().getCode()).isEqualTo(ErrorCode.UNCATEGORIZED_EXCEPTION.getCode());
        assertThat(res.getBody().getTraceId()).isNotBlank();
    }
}
