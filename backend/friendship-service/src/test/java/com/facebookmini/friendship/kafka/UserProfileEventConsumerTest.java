package com.facebookmini.friendship.kafka;

import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.friendship.entity.UserProfileCache;
import com.facebookmini.friendship.repository.UserProfileCacheRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserProfileEventConsumerTest {

    @Mock
    private UserProfileCacheRepository cacheRepository;

    @InjectMocks
    private UserProfileEventConsumer consumer;

    @Test
    @DisplayName("consumeProfileUpdate updates displayName, avatarUrl, and isVerified")
    void consumeProfileUpdate_success() {
        UserProfileCache existing = new UserProfileCache();
        existing.setUserId("user-1");
        existing.setDisplayName("Old Name");
        existing.setIsVerified(false);

        when(cacheRepository.findById("user-1")).thenReturn(Optional.of(existing));

        UserProfileUpdatedEvent event = new UserProfileUpdatedEvent(
                "user-1",
                "kiet",
                "Kiet Nguyen",
                "https://avatar.png",
                true
        );

        consumer.consumeProfileUpdate(event);

        ArgumentCaptor<UserProfileCache> captor = ArgumentCaptor.forClass(UserProfileCache.class);
        verify(cacheRepository).save(captor.capture());

        UserProfileCache saved = captor.getValue();
        assertThat(saved.getUserId()).isEqualTo("user-1");
        assertThat(saved.getUsername()).isEqualTo("kiet");
        assertThat(saved.getDisplayName()).isEqualTo("Kiet Nguyen");
        assertThat(saved.getAvatarUrl()).isEqualTo("https://avatar.png");
        assertThat(saved.getIsVerified()).isTrue();
    }
}
