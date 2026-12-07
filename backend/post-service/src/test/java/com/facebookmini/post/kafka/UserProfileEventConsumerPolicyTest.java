package com.facebookmini.post.kafka;

import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.event.UserRegisteredEvent;
import com.facebookmini.post.entity.AuthorProfileCache;
import com.facebookmini.post.repository.AuthorProfileCacheRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserProfileEventConsumerPolicyTest {

    @Mock
    private AuthorProfileCacheRepository cacheRepository;

    @InjectMocks
    private UserProfileEventConsumer consumer;

    @Test
    @DisplayName("consumeProfileUpdate creates new cache entry when absent and ignores null/blank username and null isVerified")
    void consumeProfileUpdate_createsNewAndSkipsBlankOptionalFields() {
        AuthorProfileCache existing = new AuthorProfileCache();
        existing.setUserId("u-1");
        existing.setUsername("original_user");
        existing.setIsVerified(true);

        when(cacheRepository.findById("u-1")).thenReturn(Optional.of(existing));
        consumer.consumeProfileUpdate(new UserProfileUpdatedEvent("u-1", "   ", "Updated Name", null, null));

        assertThat(existing.getUsername()).isEqualTo("original_user");
        assertThat(existing.getDisplayName()).isEqualTo("Updated Name");
        assertThat(existing.getIsVerified()).isTrue();
        assertThat(existing.getUpdatedAt()).isNotNull();

        when(cacheRepository.findById("u-new")).thenReturn(Optional.empty());
        consumer.consumeProfileUpdate(new UserProfileUpdatedEvent("u-new", null, "New User", "av.png", false));

        ArgumentCaptor<AuthorProfileCache> captor = ArgumentCaptor.forClass(AuthorProfileCache.class);
        verify(cacheRepository, org.mockito.Mockito.times(2)).save(captor.capture());
        AuthorProfileCache created = captor.getValue();
        assertThat(created.getUserId()).isEqualTo("u-new");
        assertThat(created.getUsername()).isNull();
        assertThat(created.getIsVerified()).isFalse();
    }

    @Test
    @DisplayName("consumeUserRegistered populates fullName for new user")
    void consumeUserRegistered_populatesFullName() {
        when(cacheRepository.findById("u-reg-1")).thenReturn(Optional.empty());

        consumer.consumeUserRegistered(new UserRegisteredEvent("u-reg-1", "minh_anh", "m@test.com", "Minh Anh"));

        ArgumentCaptor<AuthorProfileCache> captor = ArgumentCaptor.forClass(AuthorProfileCache.class);
        verify(cacheRepository).save(captor.capture());
        assertThat(captor.getValue().getUsername()).isEqualTo("minh_anh");
        assertThat(captor.getValue().getDisplayName()).isEqualTo("Minh Anh");
    }

    @Test
    @DisplayName("consumeUserRegistered falls back to username when fullName is blank or null")
    void consumeUserRegistered_fallsBackToUsernameWhenFullNameBlank() {
        when(cacheRepository.findById("u-reg-2")).thenReturn(Optional.empty());

        consumer.consumeUserRegistered(new UserRegisteredEvent("u-reg-2", "hoang_nam", "h@test.com", "   "));

        ArgumentCaptor<AuthorProfileCache> captor = ArgumentCaptor.forClass(AuthorProfileCache.class);
        verify(cacheRepository).save(captor.capture());
        assertThat(captor.getValue().getDisplayName()).isEqualTo("hoang_nam");
    }

    @Test
    @DisplayName("consumeUserRegistered preserves existing non-blank displayName on out-of-order/duplicate event")
    void consumeUserRegistered_preservesExistingDisplayName() {
        AuthorProfileCache existing = new AuthorProfileCache();
        existing.setUserId("u-reg-3");
        existing.setUsername("old_u");
        existing.setDisplayName("Already Updated Profile Name");
        when(cacheRepository.findById("u-reg-3")).thenReturn(Optional.of(existing));

        consumer.consumeUserRegistered(new UserRegisteredEvent("u-reg-3", "  ", "e@test.com", "Stale Name"));

        assertThat(existing.getUsername()).isEqualTo("old_u");
        assertThat(existing.getDisplayName()).isEqualTo("Already Updated Profile Name");
        verify(cacheRepository).save(existing);
    }
}
