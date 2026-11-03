package com.facebookmini.post.dto;

import com.facebookmini.common.constant.CommonConstants;

import java.io.Serializable;

public record AuthorSummary(
        String id,
        String displayName,
        String avatarUrl,
        Boolean isVerified
) implements Serializable {

    public AuthorSummary(String id, String displayName, String avatarUrl) {
        this(id, displayName, avatarUrl, false);
    }

    public static AuthorSummary defaultFor(String userId) {
        return new AuthorSummary(userId, CommonConstants.resolveDisplayName(null), null, false);
    }
}
