package com.facebookmini.post.constant;

import com.facebookmini.common.util.Pageables;

public final class PostConstants {

    private PostConstants() {}

    public static final int DEFAULT_FEED_SIZE = Pageables.DEFAULT_SIZE;
    public static final int MIN_FEED_SIZE = 1;
    public static final int MAX_FEED_SIZE = 100;
    public static final String INITIAL_FEED_CURSOR = "first";
}
