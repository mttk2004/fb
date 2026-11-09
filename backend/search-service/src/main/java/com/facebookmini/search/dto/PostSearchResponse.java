package com.facebookmini.search.dto;

import com.facebookmini.search.document.PostDocument;

import java.time.Instant;
import java.util.List;

public record PostSearchResponse(
        String id,
        String userId,
        String authorName,
        String authorAvatarUrl,
        List<String> mediaUrls,
        String content,
        String visibility,
        Instant createdAt
) {
    public static PostSearchResponse from(PostDocument doc) {
        if (doc == null) {
            return null;
        }
        return new PostSearchResponse(
                doc.getId(),
                doc.getUserId(),
                doc.getAuthorName(),
                doc.getAuthorAvatarUrl(),
                doc.getMediaUrls(),
                doc.getContent(),
                doc.getVisibility(),
                doc.getCreatedAt()
        );
    }
}
