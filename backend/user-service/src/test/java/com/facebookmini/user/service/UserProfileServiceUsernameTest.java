package com.facebookmini.user.service;

import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.user.client.FriendshipClient;
import com.facebookmini.user.dto.UserProfileResponse;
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

import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserProfileServiceUsernameTest {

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
    @DisplayName("getProfileByUsername should return full profile for own profile without redundant findByUserId call")
    void testGetProfileByUsernameSelf() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setUsername("john_doe");
        profile.setFullName("John Doe");
        profile.setDob(LocalDate.of(2000, 1, 1));

        when(userProfileRepository.findByUsername("john_doe")).thenReturn(Optional.of(profile));

        UserProfileResponse response = userProfileService.getProfileByUsername("john_doe", "user-1");

        assertNotNull(response);
        assertEquals("user-1", response.userId());
        assertEquals("john_doe", response.username());
        assertEquals(LocalDate.of(2000, 1, 1), response.dob());
        verify(userProfileRepository).findByUsername("john_doe");
        verify(userProfileRepository, never()).findByUserId(any());
    }

    @Test
    @DisplayName("getProfileByUsername should sanitize sensitive data for guest viewer without redundant findByUserId call")
    void testGetProfileByUsernameGuestSanitized() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setUsername("john_doe");
        profile.setFullName("John Doe");
        profile.setDob(LocalDate.of(2000, 1, 1));

        when(userProfileRepository.findByUsername("john_doe")).thenReturn(Optional.of(profile));

        UserProfileResponse response = userProfileService.getProfileByUsername("john_doe", null);

        assertNotNull(response);
        assertEquals("user-1", response.userId());
        assertEquals("john_doe", response.username());
        assertNull(response.dob()); // Sanitized for guest
        verify(userProfileRepository).findByUsername("john_doe");
        verify(userProfileRepository, never()).findByUserId(any());
    }

    @Test
    @DisplayName("getProfileByUsername should throw TARGET_USER_BLOCKED when relationship is blocked")
    void testGetProfileByUsernameBlocked() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-2");
        profile.setUsername("alice");

        when(userProfileRepository.findByUsername("alice")).thenReturn(Optional.of(profile));
        when(friendshipClient.isBlocked("user-1", "user-2")).thenReturn(true);

        BusinessException ex = assertThrows(BusinessException.class, () ->
                userProfileService.getProfileByUsername("alice", "user-1")
        );

        assertEquals(ErrorCode.TARGET_USER_BLOCKED, ex.getErrorCode());
        verify(userProfileRepository).findByUsername("alice");
        verify(userProfileRepository, never()).findByUserId(any());
    }

    @Test
    @DisplayName("getProfileByUsername should lookup username in lowercase (Case-Insensitive)")
    void testGetProfileByUsernameCaseInsensitive() {
        UserProfile profile = new UserProfile();
        profile.setUserId("user-1");
        profile.setUsername("john_doe");
        profile.setFullName("John Doe");

        when(userProfileRepository.findByUsername("john_doe")).thenReturn(Optional.of(profile));

        UserProfileResponse response = userProfileService.getProfileByUsername("John_Doe", "user-1");

        assertNotNull(response);
        assertEquals("user-1", response.userId());
        assertEquals("john_doe", response.username());
        verify(userProfileRepository).findByUsername("john_doe");
    }

    @Test
    @DisplayName("getProfileByUsername should throw USER_NOT_FOUND when username does not exist")
    void testGetProfileByUsernameNotFound() {
        when(userProfileRepository.findByUsername("nonexistent")).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () ->
                userProfileService.getProfileByUsername("nonexistent", "user-1")
        );

        assertEquals(ErrorCode.USER_NOT_FOUND, ex.getErrorCode());
    }
}
