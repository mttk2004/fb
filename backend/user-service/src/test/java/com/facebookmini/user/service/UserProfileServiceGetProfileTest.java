package com.facebookmini.user.service;

import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.user.client.FriendshipClient;
import com.facebookmini.user.dto.UserProfileResponse;
import com.facebookmini.user.entity.Gender;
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
class UserProfileServiceGetProfileTest {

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

    private UserProfile createSampleProfile(String userId, String username) {
        UserProfile profile = new UserProfile();
        profile.setId("p-" + userId);
        profile.setUserId(userId);
        profile.setUsername(username);
        profile.setFullName("Nguyễn Văn A");
        profile.setBio("My bio");
        profile.setAvatarUrl("http://avatar.png");
        profile.setCoverUrl("http://cover.png");
        profile.setDob(LocalDate.of(1995, 5, 20));
        profile.setGender(Gender.MALE);
        return profile;
    }

    @Test
    @DisplayName("getProfile() for own profile should return full profile without sanitization")
    void testGetProfile_ownProfile() {
        UserProfile profile = createSampleProfile("usr-1", "van_a");
        when(userProfileRepository.findByUserId("usr-1")).thenReturn(Optional.of(profile));

        UserProfileResponse response = userProfileService.getProfile("usr-1", "usr-1");

        assertNotNull(response);
        assertEquals("van_a", response.username());
        assertEquals("Nguyễn Văn A", response.fullName());
        assertEquals(LocalDate.of(1995, 5, 20), response.dob());
        verify(friendshipClient, never()).isBlocked(anyString(), anyString());
    }

    @Test
    @DisplayName("getProfile() for guest (unauthenticated) should sanitize sensitive date of birth")
    void testGetProfile_guestView() {
        UserProfile profile = createSampleProfile("usr-1", "van_a");
        when(userProfileRepository.findByUserId("usr-1")).thenReturn(Optional.of(profile));

        UserProfileResponse response = userProfileService.getProfile("usr-1", null);

        assertNotNull(response);
        assertEquals("van_a", response.username());
        assertNull(response.dob()); // Sanitized for guests
        verify(friendshipClient, never()).isBlocked(anyString(), anyString());
    }

    @Test
    @DisplayName("getProfile() for other user should throw TARGET_USER_BLOCKED when blocked")
    void testGetProfile_blockedUser() {
        UserProfile profile = createSampleProfile("target-1", "target_user");
        when(userProfileRepository.findByUserId("target-1")).thenReturn(Optional.of(profile));
        when(friendshipClient.isBlocked("viewer-1", "target-1")).thenReturn(true);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> userProfileService.getProfile("target-1", "viewer-1"));

        assertEquals(ErrorCode.TARGET_USER_BLOCKED, ex.getErrorCode());
    }

    @Test
    @DisplayName("getProfile() for other user should succeed when not blocked")
    void testGetProfile_otherUser_success() {
        UserProfile profile = createSampleProfile("target-1", "target_user");
        when(userProfileRepository.findByUserId("target-1")).thenReturn(Optional.of(profile));
        when(friendshipClient.isBlocked("viewer-1", "target-1")).thenReturn(false);

        UserProfileResponse response = userProfileService.getProfile("target-1", "viewer-1");

        assertNotNull(response);
        assertEquals("target_user", response.username());
    }

    @Test
    @DisplayName("getProfile() should throw USER_NOT_FOUND when user does not exist")
    void testGetProfile_notFound() {
        when(userProfileRepository.findByUserId("nonexistent")).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class,
                () -> userProfileService.getProfile("nonexistent", "viewer-1"));

        assertEquals(ErrorCode.USER_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("getProfileByUsername() should find user by lowercase username")
    void testGetProfileByUsername_success() {
        UserProfile profile = createSampleProfile("usr-1", "hoangnam");
        when(userProfileRepository.findByUsername("hoangnam")).thenReturn(Optional.of(profile));

        UserProfileResponse response = userProfileService.getProfileByUsername("HoangNam", "usr-1");

        assertNotNull(response);
        assertEquals("hoangnam", response.username());
    }

    @Test
    @DisplayName("getProfileByUsername() should throw USER_NOT_FOUND for blank username")
    void testGetProfileByUsername_blankUsername() {
        BusinessException ex = assertThrows(BusinessException.class,
                () -> userProfileService.getProfileByUsername("  ", "usr-1"));

        assertEquals(ErrorCode.USER_NOT_FOUND, ex.getErrorCode());
        verify(userProfileRepository, never()).findByUsername(anyString());
    }
}
