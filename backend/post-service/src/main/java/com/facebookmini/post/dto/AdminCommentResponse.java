package com.facebookmini.post.dto;

import java.io.Serializable;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

public record AdminCommentResponse(
        String id,
        String postId,
        String userId,
        String parentId,
        AuthorSummary author,
        String content,
        long likesCount,
        Instant createdAt,
        List<AdminCommentResponse> replies
) implements Serializable {
    public AdminCommentResponse {
        if (replies == null) {
            replies = new ArrayList<>();
        }
    }
}
