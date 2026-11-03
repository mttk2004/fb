package com.facebookmini.friendship.dto;

public interface FriendSuggestionProjection {
    String getUserId();
    String getUsername();
    String getDisplayName();
    String getAvatarUrl();
    Boolean getIsVerified();
    Long getMutualFriendsCount();
}
