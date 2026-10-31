package com.facebookmini.post.dto;

import com.facebookmini.post.entity.PostComment;

import java.io.Serializable;
import java.time.Instant;

public record CommentResponse(
        String id,
        String postId,
        String userId,
        String parentId,
        AuthorSummary author,
        String content,
        long replyCount,
        long likesCount,
        boolean isLikedByMe,
        boolean isEdited,
        Instant createdAt,
        Instant updatedAt
) implements Serializable {

    public static CommentResponse from(
            PostComment comment,
            AuthorSummary author,
            long replyCount,
            long likesCount,
            boolean isLikedByMe
    ) {
        return new CommentResponse(
                comment.getId(),
                comment.getPostId(),
                comment.getUserId(),
                comment.getParentId(),
                author,
                comment.getContent(),
                replyCount,
                likesCount,
                isLikedByMe,
                comment.isEdited(),
                comment.getCreatedAt(),
                comment.getUpdatedAt()
        );
    }

    public static CommentResponse from(PostComment comment, AuthorSummary author, long replyCount) {
        return from(comment, author, replyCount, 0L, false);
    }

    public static CommentResponse from(PostComment comment, AuthorSummary author) {
        return from(comment, author, 0L, 0L, false);
    }

    public static CommentResponse from(PostComment comment) {
        return from(comment, AuthorSummary.defaultFor(comment.getUserId()), 0L, 0L, false);
    }
}
