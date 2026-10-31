package com.facebookmini.common.constant;

public final class CommonConstants {

    private CommonConstants() {}

    public static final String DEFAULT_DISPLAY_NAME = "Người dùng";

    public static String resolveDisplayName(String rawName) {
        return (rawName != null && !rawName.isBlank()) ? rawName.trim() : DEFAULT_DISPLAY_NAME;
    }
}
