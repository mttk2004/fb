package com.facebookmini.post.dto;

import java.time.Instant;

public record FeedCursor(
        Instant createdAt,
        String id
) {
}
