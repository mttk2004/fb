package com.facebookmini.common.constant;

public final class SecurityConstants {

    private SecurityConstants() {}

    /**
     * Header danh tính người dùng do API Gateway giải mã từ JWT và chuyển tiếp xuống các service downstream.
     */
    public static final String USER_ID_HEADER = "X-User-Id";

    /**
     * Header vai trò người dùng (ROLE_USER, ROLE_ADMIN) do API Gateway chuyển tiếp xuống downstream.
     */
    public static final String USER_ROLE_HEADER = "X-User-Role";

    /**
     * Tiền tố Bearer của HTTP Authorization header.
     */
    public static final String BEARER_TOKEN_PREFIX = "Bearer ";

    /**
     * Header chứa Shared Secret Key do API Gateway đính kèm khi chuyển tiếp request vào mạng nội bộ.
     */
    public static final String INTERNAL_SECRET_HEADER = "X-Internal-Secret";
}
