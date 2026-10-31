package com.facebookmini.common.event;

import java.time.Instant;
import java.util.Collections;
import java.util.List;

public record PostSearchEvent(
        String postId,
        String userId,
        String authorName,
        String authorAvatarUrl,
        List<String> mediaUrls,
        String content,
        String visibility,
        PostSearchAction action,
        Instant timestamp
) {
    public PostSearchEvent(
            String postId,
            String userId,
            String content,
            String visibility,
            PostSearchAction action,
            Instant timestamp
    ) {
        this(postId, userId, null, null, Collections.emptyList(), content, visibility, action, timestamp);
    }
}
