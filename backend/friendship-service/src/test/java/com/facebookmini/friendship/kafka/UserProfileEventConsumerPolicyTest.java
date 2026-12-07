package com.facebookmini.friendship.kafka;

import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.event.UserRegisteredEvent;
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
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserProfileEventConsumerPolicyTest {

    @Mock
    private UserProfileCacheRepository cacheRepository;

    @InjectMocks
    private UserProfileEventConsumer consumer;

    @Test
    @DisplayName("consumeProfileUpdate handles new entity, blank username, and null isVerified")
    void consumeProfileUpdate_edgeCases() {
        UserProfileCache existing = new UserProfileCache();
        existing.setUserId("u-1");
        existing.setUsername("keep_me");
        existing.setIsVerified(true);
        when(cacheRepository.findById("u-1")).thenReturn(Optional.of(existing));

        consumer.consumeProfileUpdate(new UserProfileUpdatedEvent("u-1", " ", "New Display", "av.png", null));
        assertThat(existing.getUsername()).isEqualTo("keep_me");
        assertThat(existing.getIsVerified()).isTrue();

        when(cacheRepository.findById("u-2")).thenReturn(Optional.empty());
        consumer.consumeProfileUpdate(new UserProfileUpdatedEvent("u-2", null, "Brand New", null, false));

        ArgumentCaptor<UserProfileCache> captor = ArgumentCaptor.forClass(UserProfileCache.class);
        verify(cacheRepository, times(2)).save(captor.capture());
        assertThat(captor.getValue().getUserId()).isEqualTo("u-2");
        assertThat(captor.getValue().getIsVerified()).isFalse();
    }

    @Test
    @DisplayName("consumeUserRegistered creates cache with fullName when provided")
    void consumeUserRegistered_withFullName() {
        when(cacheRepository.findById("u-10")).thenReturn(Optional.empty());

        consumer.consumeUserRegistered(new UserRegisteredEvent("u-10", "lan_chi", "l@test.com", "Lan Chi"));

        ArgumentCaptor<UserProfileCache> captor = ArgumentCaptor.forClass(UserProfileCache.class);
        verify(cacheRepository).save(captor.capture());
        assertThat(captor.getValue().getUsername()).isEqualTo("lan_chi");
        assertThat(captor.getValue().getDisplayName()).isEqualTo("Lan Chi");
    }

    @Test
    @DisplayName("consumeUserRegistered falls back to username when fullName is null/blank")
    void consumeUserRegistered_fallbackToUsername() {
        when(cacheRepository.findById("u-11")).thenReturn(Optional.empty());

        consumer.consumeUserRegistered(new UserRegisteredEvent("u-11", "duc_huy", "d@test.com", null));

        ArgumentCaptor<UserProfileCache> captor = ArgumentCaptor.forClass(UserProfileCache.class);
        verify(cacheRepository).save(captor.capture());
        assertThat(captor.getValue().getDisplayName()).isEqualTo("duc_huy");
    }

    @Test
    @DisplayName("consumeUserRegistered does not overwrite existing non-blank displayName")
    void consumeUserRegistered_idempotentOnExistingDisplayName() {
        UserProfileCache existing = new UserProfileCache();
        existing.setUserId("u-12");
        existing.setUsername("curr_user");
        existing.setDisplayName("Current Name");
        when(cacheRepository.findById("u-12")).thenReturn(Optional.of(existing));

        consumer.consumeUserRegistered(new UserRegisteredEvent("u-12", "", "e@test.com", "Old Reg Name"));

        assertThat(existing.getUsername()).isEqualTo("curr_user");
        assertThat(existing.getDisplayName()).isEqualTo("Current Name");
        verify(cacheRepository).save(existing);
    }
}
