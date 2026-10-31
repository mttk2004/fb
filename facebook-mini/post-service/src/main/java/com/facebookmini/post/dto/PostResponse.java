package com.facebookmini.post.dto;

import com.facebookmini.post.entity.Post;

import java.io.Serializable;
import java.time.Instant;
import java.util.List;

public record PostResponse(
        String id,
        String userId,
        AuthorSummary author,
        String content,
        String visibility,
        List<String> mediaUrls,
        long likesCount,
        long commentsCount,
        boolean isLikedByMe,
        boolean isEdited,
        Instant createdAt,
        Instant updatedAt
) implements Serializable {

    public static PostResponse from(
            Post post,
            AuthorSummary author,
            long likesCount,
            long commentsCount,
            boolean isLikedByMe
    ) {
        return new PostResponse(
                post.getId(),
                post.getUserId(),
                author,
                post.getContent(),
                post.getVisibility().name(),
                post.getMediaUrls(),
                likesCount,
                commentsCount,
                isLikedByMe,
                post.isEdited(),
                post.getCreatedAt(),
                post.getUpdatedAt()
        );
    }

    public static PostResponse from(Post post, AuthorSummary author) {
        return from(post, author, 0L, 0L, false);
    }

    public static PostResponse from(Post post) {
        return from(post, AuthorSummary.defaultFor(post.getUserId()), 0L, 0L, false);
    }
}
