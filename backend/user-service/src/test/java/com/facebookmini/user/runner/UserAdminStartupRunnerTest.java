package com.facebookmini.user.runner;

import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.repository.UserProfileRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.List;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserAdminStartupRunnerTest {

    @Mock
    private UserProfileRepository userProfileRepository;

    @Mock
    private StringRedisTemplate stringRedisTemplate;

    @Mock
    private ValueOperations<String, String> valueOperations;

    @InjectMocks
    private UserAdminStartupRunner runner;

    @Test
    @DisplayName("syncLockedUsersToRedisOnStartup should populate locked users into Redis")
    void syncLockedUsers_success() {
        UserProfile locked1 = new UserProfile();
        locked1.setUserId("user-locked-1");
        locked1.setIsActive(false);

        UserProfile locked2 = new UserProfile();
        locked2.setUserId("user-locked-2");
        locked2.setIsActive(false);

        when(userProfileRepository.findByIsActiveFalse()).thenReturn(List.of(locked1, locked2));
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);

        runner.syncLockedUsersToRedisOnStartup();

        verify(valueOperations).set(RedisCacheConstants.LOCKED_USER_PREFIX + "user-locked-1", "true");
        verify(valueOperations).set(RedisCacheConstants.LOCKED_USER_PREFIX + "user-locked-2", "true");
    }

    @Test
    @DisplayName("syncLockedUsersToRedisOnStartup should handle empty list gracefully")
    void syncLockedUsers_empty() {
        when(userProfileRepository.findByIsActiveFalse()).thenReturn(List.of());

        runner.syncLockedUsersToRedisOnStartup();

        verify(stringRedisTemplate, never()).opsForValue();
    }

    @Test
    @DisplayName("syncLockedUsersToRedisOnStartup should catch exceptions without propagating")
    void syncLockedUsers_exceptionHandling() {
        when(userProfileRepository.findByIsActiveFalse()).thenThrow(new RuntimeException("DB Connection failed"));

        // Should not throw exception
        runner.syncLockedUsersToRedisOnStartup();
    }
}
