package com.facebookmini.search.dto;

import com.facebookmini.search.document.UserDocument;

public record UserSearchResponse(
        String id,
        String userId,
        String username,
        String fullName,
        String avatarUrl,
        Boolean isVerified
) {
    public static UserSearchResponse from(UserDocument doc) {
        if (doc == null) {
            return null;
        }
        return new UserSearchResponse(
                doc.getId(),
                doc.getUserId(),
                doc.getUsername(),
                doc.getFullName(),
                doc.getAvatarUrl(),
                doc.getIsVerified()
        );
    }
}
