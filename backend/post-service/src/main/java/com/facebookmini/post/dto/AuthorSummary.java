package com.facebookmini.post.dto;

import com.facebookmini.common.constant.CommonConstants;

import java.io.Serializable;

public record AuthorSummary(
        String id,
        String username,
        String displayName,
        String avatarUrl,
        Boolean isVerified
) implements Serializable {

    public AuthorSummary(String id, String displayName, String avatarUrl) {
        this(id, null, displayName, avatarUrl, false);
    }

    public AuthorSummary(String id, String displayName, String avatarUrl, Boolean isVerified) {
        this(id, null, displayName, avatarUrl, isVerified);
    }

    public static AuthorSummary defaultFor(String userId) {
        return new AuthorSummary(userId, null, CommonConstants.resolveDisplayName(null), null, false);
    }
}
