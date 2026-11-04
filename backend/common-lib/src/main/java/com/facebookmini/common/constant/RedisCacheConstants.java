package com.facebookmini.common.constant;

public final class RedisCacheConstants {

    private RedisCacheConstants() {}

    // 1. Auth & Gateway: Token Blacklist (vô hiệu hóa token sau khi đăng xuất)
    public static final String BLACKLIST_TOKEN_PREFIX = "blacklist:";

    // 2. Feed Cache & Invalidation Versioning
    public static final String FEED_CACHE_PREFIX = "feed:";
    public static final String FEED_VERSION_PREFIX = "feed:version:";

    // 3. Post Interaction Counts
    public static final String POST_LIKE_COUNT_PREFIX = "post:likes_count:";
    public static final String POST_COMMENT_COUNT_PREFIX = "post:comments_count:";

    // 4. Password Reset OTP, Cooldown & Brute-force Attempts
    public static final String PASSWORD_RESET_OTP_PREFIX = "auth:reset_pwd:";
    public static final String PASSWORD_RESET_COOLDOWN_PREFIX = "auth:reset_pwd_cooldown:";
    public static final String PASSWORD_RESET_ATTEMPTS_PREFIX = "auth:reset_pwd_attempts:";

    // 5. Account Verification OTP, Cooldown & Brute-force Attempts
    public static final String ACCOUNT_VERIFY_OTP_PREFIX = "auth:verify_email:";
    public static final String ACCOUNT_VERIFY_COOLDOWN_PREFIX = "auth:verify_email_cooldown:";
    public static final String ACCOUNT_VERIFY_ATTEMPTS_PREFIX = "auth:verify_email_attempts:";

    // 6. Comment Interaction Counts
    public static final String COMMENT_LIKE_COUNT_PREFIX = "comment:likes_count:";

    // 7. Pending Registration Full Name (lưu tạm chờ kích hoạt OTP)
    public static final String PENDING_REGISTRATION_NAME_PREFIX = "auth:pending_name:";

    // 8. Locked / Suspended Users (Vô hiệu hóa truy cập tức thì tại API Gateway)
    public static final String LOCKED_USER_PREFIX = "user:locked:";
}
