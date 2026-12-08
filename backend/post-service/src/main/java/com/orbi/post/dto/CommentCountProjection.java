package com.orbi.post.dto;

public interface CommentCountProjection {
    String getPostId();
    long getCount();
}
