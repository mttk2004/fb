package com.facebookmini.post.dto;

import java.io.Serializable;

public record TrendingHashtagResponse(
        String tag,
        long count
) implements Serializable {}
