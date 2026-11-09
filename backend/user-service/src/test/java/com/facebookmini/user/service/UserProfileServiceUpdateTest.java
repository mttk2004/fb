package com.facebookmini.user.service;

import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.user.client.FriendshipClient;
import com.facebookmini.user.dto.UpdateProfileRequest;
import com.facebookmini.user.dto.UserProfileResponse;
import com.facebookmini.user.entity.UserOutboxEvent;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.mapper.UserProfileMapper;
import com.facebookmini.user.repository.UserOutboxEventRepository;
import com.facebookmini.user.repository.UserProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserProfileServiceUpdateTest {

    @Mock
    private UserProfileRepository userProfileRepository;
    @Mock
    private UserProfileMapper userProfileMapper;
    @Mock
    private UserOutboxEventRepository outboxEventRepository;
    @Mock
    private OutboxEventPublisherHelper outboxHelper;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private FriendshipClient friendshipClient;
    @Mock
    private org.springframework.data.redis.core.StringRedisTemplate stringRedisTemplate;

    private UserProfileService userProfileService;

    @BeforeEach
    void setUp() {
        userProfileService = new UserProfileService(
                userProfileRepository,
                userProfileMapper,
                outboxEventRepository,
                outboxHelper,
                eventPublisher,
                friendshipClient,
                stringRedisTemplate
        );
    }

    @Test
    @DisplayName("UpdateProfileRequest isEmpty correctly handles null vs empty bio")
    void testUpdateProfileRequestIsEmpty() {
        UpdateProfileRequest allNull = new UpdateProfileRequest(
                null, null, null, null, null, null, null, null
        );
        assertTrue(allNull.isEmpty());

        UpdateProfileRequest onlyEmptyBio = new UpdateProfileRequest(
                null, null, null, null, null, null, null, ""
        );
        assertFalse(onlyEmptyBio.isEmpty(), "Bio explicitly provided as empty string should not be considered empty request");

        UpdateProfileRequest onlyWhitespaceBio = new UpdateProfileRequest(
                null, null, null, null, null, null, null, "   "
        );
        assertFalse(onlyWhitespaceBio.isEmpty(), "Bio explicitly provided as whitespace should not be considered empty request");
    }

    @Test
    @DisplayName("updateProfile should reset bio to null when empty string is provided")
    void testUpdateProfile_clearBioWithEmptyString() {
        UserProfile existing = new UserProfile();
        existing.setUserId("user-1");
        existing.setUsername("john_doe");
        existing.setFullName("John Doe");
        existing.setBio("Existing bio");

        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(existing));
        when(userProfileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));
        when(outboxHelper.buildEvent(any(), any(), any(), any(OutboxEventType.class), any())).thenReturn(new UserOutboxEvent());

        UpdateProfileRequest request = new UpdateProfileRequest(
                null, null, null, null, null, null, null, ""
        );

        UserProfileResponse response = userProfileService.updateProfile("user-1", request);

        assertNotNull(response);
        assertNull(existing.getBio(), "Bio should be reset to null");
        verify(userProfileRepository).save(existing);
    }

    @Test
    @DisplayName("updateProfile should keep existing bio when bio is null in request")
    void testUpdateProfile_keepBioWhenNull() {
        UserProfile existing = new UserProfile();
        existing.setUserId("user-1");
        existing.setUsername("john_doe");
        existing.setFullName("John Doe");
        existing.setBio("Existing bio");

        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(existing));
        when(userProfileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));
        when(outboxHelper.buildEvent(any(), any(), any(), any(OutboxEventType.class), any())).thenReturn(new UserOutboxEvent());

        UpdateProfileRequest request = new UpdateProfileRequest(
                "Jane Doe", null, null, null, null, null, null, null
        );

        UserProfileResponse response = userProfileService.updateProfile("user-1", request);

        assertNotNull(response);
        assertEquals("Existing bio", existing.getBio(), "Bio should remain unchanged when null");
    }

    @Test
    @DisplayName("updateProfile should update bio with trimmed content when non-empty string is provided")
    void testUpdateProfile_updateBioContent() {
        UserProfile existing = new UserProfile();
        existing.setUserId("user-1");
        existing.setUsername("john_doe");
        existing.setFullName("John Doe");
        existing.setBio("Old bio");

        when(userProfileRepository.findByUserId("user-1")).thenReturn(Optional.of(existing));
        when(userProfileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));
        when(outboxHelper.buildEvent(any(), any(), any(), any(OutboxEventType.class), any())).thenReturn(new UserOutboxEvent());

        UpdateProfileRequest request = new UpdateProfileRequest(
                null, null, null, null, null, null, null, "  New cool bio  "
        );

        UserProfileResponse response = userProfileService.updateProfile("user-1", request);

        assertNotNull(response);
        assertEquals("New cool bio", existing.getBio(), "Bio should be updated and trimmed");
    }
}
