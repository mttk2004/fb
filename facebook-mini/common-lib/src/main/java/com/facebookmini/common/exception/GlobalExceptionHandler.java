package com.facebookmini.common.exception;

import com.facebookmini.common.dto.ApiResponse;
import io.micrometer.tracing.Tracer;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingPathVariableException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.util.List;
import java.util.UUID;

@RestControllerAdvice
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@Slf4j
public class GlobalExceptionHandler {

    @Autowired(required = false)
    private Tracer tracer;

    private String resolveTraceId(HttpServletRequest request) {
        try {
            if (tracer != null && tracer.currentSpan() != null && tracer.currentSpan().context() != null) {
                String traceId = tracer.currentSpan().context().traceId();
                if (traceId != null && !traceId.isBlank()) {
                    return traceId;
                }
            }
        } catch (Exception ignored) {
        }

        String mdcTraceId = MDC.get("traceId");
        if (mdcTraceId != null && !mdcTraceId.isBlank()) {
            return mdcTraceId;
        }

        if (request != null) {
            String headerTraceId = request.getHeader("X-Trace-Id");
            if (headerTraceId != null && !headerTraceId.isBlank()) {
                return headerTraceId;
            }
            String headerRequestId = request.getHeader("X-Request-Id");
            if (headerRequestId != null && !headerRequestId.isBlank()) {
                return headerRequestId;
            }
        }

        return UUID.randomUUID().toString();
    }

    /**
     * Bắt lỗi nghiệp vụ (BusinessException) do chính developer ném ra.
     * Thường là các lỗi HTTP 400 (Bad Request).
     */
    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ApiResponse<Void>> handleBusinessException(BusinessException e, HttpServletRequest request) {
        ErrorCode errorCode = e.getErrorCode();
        ApiResponse<Void> response = ApiResponse.error(errorCode.getCode(), errorCode.getMessage());
        response.setTraceId(resolveTraceId(request));
        return ResponseEntity.status(errorCode.getHttpStatus()).body(response);
    }

    /**
     * Bắt lỗi Validation (Khi dùng @Valid ở Controller).
     * Sẽ map danh sách lỗi của Spring vào mảng FieldErrorDetail của ApiResponse.
     */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse<Void>> handleValidationException(
            MethodArgumentNotValidException e,
            HttpServletRequest request
    ) {
        List<ApiResponse.FieldErrorDetail> errors = e.getBindingResult()
                .getFieldErrors()
                .stream()
                .map(error -> new ApiResponse.FieldErrorDetail(error.getField(), error.getDefaultMessage()))
                .toList();

        ApiResponse<Void> response = ApiResponse.error(
                ErrorCode.INVALID_REQUEST_BODY.getCode(),
                ErrorCode.INVALID_REQUEST_BODY.getMessage(),
                errors
        );
        response.setTraceId(resolveTraceId(request));
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
    }

    /**
     * Bắt lỗi Validation trên tham số URL (@RequestParam, @PathVariable).
     */
    @ExceptionHandler({ConstraintViolationException.class, HandlerMethodValidationException.class})
    public ResponseEntity<ApiResponse<Void>> handleConstraintViolation(
            Exception e,
            HttpServletRequest request
    ) {
        log.warn("Parameter validation failed: {}", e.getMessage());
        List<ApiResponse.FieldErrorDetail> errors = null;
        if (e instanceof ConstraintViolationException cve) {
            errors = cve.getConstraintViolations().stream()
                    .map(cv -> new ApiResponse.FieldErrorDetail(
                            cv.getPropertyPath().toString(),
                            cv.getMessage()
                    ))
                    .toList();
        } else if (e instanceof HandlerMethodValidationException hmve) {
            errors = hmve.getAllValidationResults().stream()
                    .flatMap(result -> {
                        String paramName = result.getMethodParameter().getParameterName();
                        if (paramName == null || paramName.isBlank()) {
                            paramName = "parameter";
                        }
                        final String finalParamName = paramName;
                        return result.getResolvableErrors().stream()
                                .map(err -> new ApiResponse.FieldErrorDetail(
                                        finalParamName,
                                        err.getDefaultMessage() != null ? err.getDefaultMessage() : "Giá trị không hợp lệ"
                                ));
                    })
                    .toList();
        }

        ApiResponse<Void> response = ApiResponse.error(
                ErrorCode.INVALID_REQUEST_BODY.getCode(),
                ErrorCode.INVALID_REQUEST_BODY.getMessage(),
                errors
        );
        response.setTraceId(resolveTraceId(request));
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
    }

    /**
     * Bắt lỗi truyền sai kiểu dữ liệu trên PathVariable hoặc RequestParam (VD: ?page=abc).
     */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiResponse<Void>> handleTypeMismatch(
            MethodArgumentTypeMismatchException e,
            HttpServletRequest request
    ) {
        log.warn("Parameter type mismatch: parameter={}, value={}", e.getName(), e.getValue());
        ApiResponse<Void> response = ApiResponse.error(
                ErrorCode.INVALID_REQUEST_BODY.getCode(),
                "Tham số '" + e.getName() + "' không đúng định dạng"
        );
        response.setTraceId(resolveTraceId(request));
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
    }

    /**
     * Bắt lỗi JSON sai cú pháp hoặc sai định dạng payload.
     */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiResponse<Void>> handleHttpMessageNotReadable(
            HttpMessageNotReadableException e,
            HttpServletRequest request
    ) {
        log.warn("Malformed JSON request: {}", e.getMessage());
        ApiResponse<Void> response = ApiResponse.error(
                ErrorCode.INVALID_REQUEST_BODY.getCode(),
                "Dữ liệu JSON gửi lên không đúng định dạng"
        );
        response.setTraceId(resolveTraceId(request));
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
    }

    /**
     * Bắt lỗi thiếu tham số query param hoặc path variable bắt buộc.
     */
    @ExceptionHandler({MissingServletRequestParameterException.class, MissingPathVariableException.class})
    public ResponseEntity<ApiResponse<Void>> handleMissingParams(
            Exception e,
            HttpServletRequest request
    ) {
        log.warn("Missing parameter: {}", e.getMessage());
        ApiResponse<Void> response = ApiResponse.error(
                ErrorCode.INVALID_REQUEST_BODY.getCode(),
                "Thiếu tham số bắt buộc trong yêu cầu: " + e.getMessage()
        );
        response.setTraceId(resolveTraceId(request));
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
    }

    /**
     * Bắt lỗi không hỗ trợ phương thức HTTP Method (GET thay vì POST, v.v.).
     */
    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiResponse<Void>> handleMethodNotAllowed(
            HttpRequestMethodNotSupportedException e,
            HttpServletRequest request
    ) {
        ApiResponse<Void> response = ApiResponse.error(
                HttpStatus.METHOD_NOT_ALLOWED.value(),
                "Phương thức " + e.getMethod() + " không được hỗ trợ trên endpoint này"
        );
        response.setTraceId(resolveTraceId(request));
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED).body(response);
    }

    /**
     * Bắt lỗi kích thước upload tập tin vượt quá giới hạn cho phép.
     */
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiResponse<Void>> handleMaxSize(
            MaxUploadSizeExceededException e,
            HttpServletRequest request
    ) {
        ApiResponse<Void> response = ApiResponse.error(
                ErrorCode.FILE_TOO_LARGE.getCode(),
                ErrorCode.FILE_TOO_LARGE.getMessage()
        );
        response.setTraceId(resolveTraceId(request));
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body(response);
    }

    /**
     * Bắt lỗi hệ thống không xác định (Exception.class).
     * Ghi log đầy đủ stack trace kèm traceId ở phía server để debug, nhưng ẩn cấu trúc nội bộ khỏi client.
     */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<Void>> handleGeneralException(
            Exception e,
            HttpServletRequest request
    ) {
        String traceId = resolveTraceId(request);
        log.error("[TraceId: {}] Unhandled System Exception: ", traceId, e);
        ErrorCode errorCode = ErrorCode.UNCATEGORIZED_EXCEPTION;
        ApiResponse<Void> response = ApiResponse.error(errorCode.getCode(), errorCode.getMessage());
        response.setTraceId(traceId);
        return ResponseEntity.status(errorCode.getHttpStatus()).body(response);
    }
}
