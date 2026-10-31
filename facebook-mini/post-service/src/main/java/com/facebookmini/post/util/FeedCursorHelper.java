package com.facebookmini.post.util;

import com.facebookmini.post.dto.FeedCursor;
import lombok.extern.slf4j.Slf4j;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;

@Slf4j
public final class FeedCursorHelper {

    private static final String DELIMITER = "#";

    private FeedCursorHelper() {
    }

    /**
     * Mã hóa mốc thời gian và ID của bài viết thành cursor dạng Base64 URL-safe.
     */
    public static String encode(Instant createdAt, String id) {
        if (createdAt == null || id == null || id.isBlank()) {
            return null;
        }
        String raw = createdAt.toString() + DELIMITER + id.trim();
        return Base64.getUrlEncoder().withoutPadding().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    /**
     * Giải mã chuỗi cursor thành đối tượng FeedCursor (createdAt, id).
     * Trả về null nếu cursor rỗng hoặc sai định dạng.
     */
    public static FeedCursor decode(String cursor) {
        if (cursor == null || cursor.isBlank()) {
            return null;
        }
        try {
            byte[] bytes = Base64.getUrlDecoder().decode(cursor.trim());
            String raw = new String(bytes, StandardCharsets.UTF_8);
            int delimiterIdx = raw.indexOf(DELIMITER);
            if (delimiterIdx <= 0 || delimiterIdx >= raw.length() - 1) {
                log.warn("Chuỗi cursor không đúng cấu trúc (thiếu dấu phân cách): {}", cursor);
                return null;
            }

            String isoTimestamp = raw.substring(0, delimiterIdx);
            String id = raw.substring(delimiterIdx + 1);

            Instant createdAt = Instant.parse(isoTimestamp);
            return new FeedCursor(createdAt, id);
        } catch (Exception e) {
            log.warn("Không thể giải mã cursor '{}': {}", cursor, e.getMessage());
            return null;
        }
    }
}
