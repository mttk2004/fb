package com.orbi.post.dto;

import java.time.Instant;

public record FeedCursor(
        Instant createdAt,
        String id
) {
}
