package com.facebookmini.common.constant;

public final class ScheduleConstants {

    private ScheduleConstants() {}

    /**
     * Biểu thức Cron: chạy lúc 03:00 AM hàng ngày.
     * Áp dụng cho các tác vụ bảo trì định kỳ ban đêm (dọn dẹp Outbox cũ, xóa Refresh Token hết hạn).
     */
    public static final String CRON_DAILY_3AM = "0 0 3 * * ?";

    /**
     * Chu kỳ lặp lại (ms) cho tiến trình quét và gửi sự kiện Outbox (2 giây).
     */
    public static final long FIXED_DELAY_OUTBOX_POLLING_MS = 2000L;
    public static final String FIXED_DELAY_OUTBOX_POLLING = "2000";
}
