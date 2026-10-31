package com.facebookmini.common.constant;

public final class KafkaTopicConstants {

    private KafkaTopicConstants() {}

    public static final String USER_REGISTERED = "user-registered-topic";
    public static final String USER_PROFILE_UPDATED = "user-profile-updated-topic";
    public static final String FRIENDSHIP_CHANGED = "friendship-changed-topic";
    public static final String POST_SEARCH = "post-search-topic";
    public static final String NOTIFICATION = "notification-topic";

    // Tiện ích alias
    public static final String USER_REGISTERED_TOPIC = USER_REGISTERED;
    public static final String USER_PROFILE_UPDATED_TOPIC = USER_PROFILE_UPDATED;
    public static final String FRIENDSHIP_CHANGED_TOPIC = FRIENDSHIP_CHANGED;
    public static final String POST_SEARCH_TOPIC = POST_SEARCH;
    public static final String NOTIFICATION_TOPIC = NOTIFICATION;
}
