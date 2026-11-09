package com.facebookmini.user.runner;

import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.repository.UserProfileRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class UserAdminStartupRunner {

    private final UserProfileRepository userProfileRepository;
    private final StringRedisTemplate stringRedisTemplate;

    @EventListener(ApplicationReadyEvent.class)
    public void syncLockedUsersToRedisOnStartup() {
        try {
            List<UserProfile> lockedProfiles = userProfileRepository.findByIsActiveFalse();
            for (UserProfile p : lockedProfiles) {
                stringRedisTemplate.opsForValue().set(RedisCacheConstants.LOCKED_USER_PREFIX + p.getUserId(), "true");
            }
            if (!lockedProfiles.isEmpty()) {
                log.info("Đã đồng bộ {} tài khoản bị khóa từ DB vào Redis", lockedProfiles.size());
            }
        } catch (Exception e) {
            log.error("Không thể đồng bộ danh sách tài khoản bị khóa vào Redis: {}", e.getMessage());
        }
    }
}
