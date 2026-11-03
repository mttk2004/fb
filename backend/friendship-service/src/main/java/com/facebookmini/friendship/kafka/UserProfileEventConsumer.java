package com.facebookmini.friendship.kafka;


import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.event.UserRegisteredEvent;
import com.facebookmini.friendship.entity.UserProfileCache;
import com.facebookmini.friendship.repository.UserProfileCacheRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.kafka.annotation.KafkaListener;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class UserProfileEventConsumer {

    private final UserProfileCacheRepository cacheRepository;

    @KafkaListener(topics = KafkaTopicConstants.USER_PROFILE_UPDATED, groupId = "friendship-service-group")
    public void consumeProfileUpdate(UserProfileUpdatedEvent event) {
        var cache = cacheRepository.findById(event.userId())
                .orElseGet(() -> {
                    var newCache = new UserProfileCache();
                    newCache.setUserId(event.userId());
                    return newCache;
                });

        if (event.username() != null && !event.username().isBlank()) {
            cache.setUsername(event.username());
        }
        cache.setDisplayName(event.displayName());
        cache.setAvatarUrl(event.avatarUrl());
        if (event.isVerified() != null) {
            cache.setIsVerified(event.isVerified());
        }
        cache.setUpdatedAt(Instant.now());

        cacheRepository.save(cache);
    }

    @KafkaListener(topics = KafkaTopicConstants.USER_REGISTERED, groupId = "friendship-service-register-group")
    public void consumeUserRegistered(UserRegisteredEvent event) {
        var cache = cacheRepository.findById(event.userId())
                .orElseGet(() -> {
                    var newCache = new UserProfileCache();
                    newCache.setUserId(event.userId());
                    return newCache;
                });

        if (event.username() != null && !event.username().isBlank()) {
            cache.setUsername(event.username());
        }
        String displayName = event.fullName() != null && !event.fullName().isBlank()
                ? event.fullName()
                : event.username();
        if (cache.getDisplayName() == null || cache.getDisplayName().isBlank()) {
            cache.setDisplayName(displayName);
        }
        cache.setUpdatedAt(Instant.now());

        cacheRepository.save(cache);
    }
}
