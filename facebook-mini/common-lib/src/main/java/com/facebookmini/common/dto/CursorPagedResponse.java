package com.facebookmini.common.dto;

import java.io.Serializable;
import java.util.Collections;
import java.util.List;

public record CursorPagedResponse<T>(
        List<T> content,
        String nextCursor,
        boolean hasMore,
        int size
) implements Serializable {

    public static <T> CursorPagedResponse<T> of(List<T> content, String nextCursor, boolean hasMore, int size) {
        return new CursorPagedResponse<>(content, nextCursor, hasMore, size);
    }

    public static <T> CursorPagedResponse<T> empty(int size) {
        return new CursorPagedResponse<>(Collections.emptyList(), null, false, size);
    }
}
