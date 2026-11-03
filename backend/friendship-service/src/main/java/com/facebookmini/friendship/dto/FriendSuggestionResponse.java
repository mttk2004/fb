package com.facebookmini.friendship.dto;

import com.facebookmini.common.constant.CommonConstants;

public record FriendSuggestionResponse(
        String userId,
        String username,
        String displayName,
        String avatarUrl,
        Boolean isVerified,
        long mutualFriendsCount
) {
    public static FriendSuggestionResponse from(FriendSuggestionProjection projection) {
        String displayName = CommonConstants.resolveDisplayName(projection.getDisplayName());
        long mutualCount = projection.getMutualFriendsCount() != null ? projection.getMutualFriendsCount() : 0L;
        return new FriendSuggestionResponse(
                projection.getUserId(),
                projection.getUsername(),
                displayName,
                projection.getAvatarUrl(),
                Boolean.TRUE.equals(projection.getIsVerified()),
                mutualCount
        );
    }
}
