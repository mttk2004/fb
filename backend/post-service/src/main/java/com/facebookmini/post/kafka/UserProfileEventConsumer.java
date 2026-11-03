package com.facebookmini.post.kafka;

import com.facebookmini.common.constant.KafkaTopicConstants;
import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.event.UserRegisteredEvent;
import com.facebookmini.post.entity.AuthorProfileCache;
import com.facebookmini.post.repository.AuthorProfileCacheRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;

import java.time.Instant;

@Service
@RequiredArgsConstructor
@Slf4j
public class UserProfileEventConsumer {

    private final AuthorProfileCacheRepository cacheRepository;

    @KafkaListener(topics = KafkaTopicConstants.USER_PROFILE_UPDATED, groupId = "post-service-profile-group")
    public void consumeProfileUpdate(UserProfileUpdatedEvent event) {
        log.info("Post Service nhận cập nhật hồ sơ tác giả: userId={}, username={}, displayName={}, isVerified={}",
                event.userId(), event.username(), event.displayName(), event.isVerified());

        var cache = cacheRepository.findById(event.userId())
                .orElseGet(() -> {
                    var newCache = new AuthorProfileCache();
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

    @KafkaListener(topics = KafkaTopicConstants.USER_REGISTERED, groupId = "post-service-register-group")
    public void consumeUserRegistered(UserRegisteredEvent event) {
        log.info("Post Service nhận người dùng mới đăng ký: userId={}, username={}",
                event.userId(), event.username());

        var cache = cacheRepository.findById(event.userId())
                .orElseGet(() -> {
                    var newCache = new AuthorProfileCache();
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
