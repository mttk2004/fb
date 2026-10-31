package com.facebookmini.post.dto;

public interface CommentCountProjection {
    String getPostId();
    long getCount();
}
