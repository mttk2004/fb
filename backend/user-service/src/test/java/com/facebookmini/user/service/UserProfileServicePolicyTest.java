package com.facebookmini.user.service;

import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.user.client.AuthInternalClient;
import com.facebookmini.user.client.FriendshipClient;
import com.facebookmini.user.client.PostInternalClient;
import com.facebookmini.user.dto.AdminPaymentOrderResponse;
import com.facebookmini.user.dto.UpdateAvatarRequest;
import com.facebookmini.user.dto.UpdateCoverRequest;
import com.facebookmini.user.dto.UpdateProfileRequest;
import com.facebookmini.user.dto.UserProfileResponse;
import com.facebookmini.user.entity.PaymentOrder;
import com.facebookmini.user.entity.UserOutboxEvent;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.mapper.UserProfileMapper;
import com.facebookmini.user.repository.PaymentOrderRepository;
import com.facebookmini.user.repository.UserOutboxEventRepository;
import com.facebookmini.user.repository.UserProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.kafka.core.KafkaTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserProfileServicePolicyTest {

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
    private StringRedisTemplate stringRedisTemplate;
    @Mock
    private ValueOperations<String, String> valueOperations;

    @Mock
    private PaymentOrderRepository paymentOrderRepository;
    @Mock
    private PostInternalClient postInternalClient;
    @Mock
    private AuthInternalClient authInternalClient;
    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;

    private UserProfileService profileService;
    private AdminServiceImpl adminService;

    @BeforeEach
    void setUp() {
        profileService = new UserProfileService(
                userProfileRepository,
                userProfileMapper,
                outboxEventRepository,
                outboxHelper,
                eventPublisher,
                friendshipClient,
                stringRedisTemplate
        );
        adminService = new AdminServiceImpl(
                userProfileRepository,
                paymentOrderRepository,
                postInternalClient,
                authInternalClient,
                kafkaTemplate,
                stringRedisTemplate
        );
    }

    private UserProfile profile(String userId, String username, LocalDate dob, String role) {
        UserProfile p = new UserProfile();
        p.setId("prof-" + userId);
        p.setUserId(userId);
        p.setUsername(username);
        p.setFullName("User " + username);
        p.setDob(dob);
        p.setRole(role);
        p.setIsActive(true);
        p.setIsVerified(false);
        return p;
    }

    @Test
    @DisplayName("P1: AdminServiceImpl.updateUserStatus must forbid locking ROLE_ADMIN (prevents self-lock & admin lockout)")
    void adminUpdateUserStatus_shouldForbidLockingAdminAccount() {
        UserProfile admin = profile("admin-system-id", "admin", null, "ROLE_ADMIN");
        when(userProfileRepository.findByUserId("admin-system-id")).thenReturn(Optional.of(admin));

        assertThatThrownBy(() -> adminService.updateUserStatus("admin-system-id", false))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FORBIDDEN);

        assertThat(admin.getIsActive()).isTrue();
        verify(userProfileRepository, never()).save(any());
        verifyNoInteractions(authInternalClient, stringRedisTemplate, kafkaTemplate);
    }

    @Test
    @DisplayName("AdminServiceImpl.getPayments falls back to default username/fullName when UserProfile is missing")
    void adminGetPayments_missingProfileFallback() {
        PaymentOrder order = new PaymentOrder();
        order.setId("ord-1");
        order.setUserId("ghost-1");
        order.setOrderCode(999L);
        order.setAmount(BigDecimal.valueOf(50000));
        order.setStatus("SUCCESS");
        order.setCreatedAt(Instant.now());

        when(paymentOrderRepository.findAll(any(PageRequest.class))).thenReturn(new PageImpl<>(List.of(order)));
        when(userProfileRepository.findByUserIdIn(Set.of("ghost-1"))).thenReturn(List.of());

        PagedResponse<AdminPaymentOrderResponse> res = adminService.getPayments(0, 10);
        assertThat(res.content()).hasSize(1);
        assertThat(res.content().getFirst().username()).isEqualTo("unknown");
        assertThat(res.content().getFirst().fullName()).isEqualTo("Người dùng");
    }

    @Test
    @DisplayName("P2: getBatchProfiles sanitizes dob for unauthenticated callers (null/blank currentUserId)")
    void getBatchProfiles_sanitizesDobForGuest() {
        UserProfile alice = profile("u-1", "alice", LocalDate.of(1998, 5, 20), "ROLE_USER");
        when(userProfileRepository.findByUserIdIn(List.of("u-1"))).thenReturn(List.of(alice));

        List<UserProfileResponse> res = profileService.getBatchProfiles(List.of("u-1"));
        assertThat(res).hasSize(1);
        assertThat(res.getFirst().dob()).isNull();
        verifyNoInteractions(friendshipClient);

        assertThat(profileService.getBatchProfiles(null, null)).isEmpty();
        assertThat(profileService.getBatchProfiles(List.of(), "u-1")).isEmpty();
    }

    @Test
    @DisplayName("P2: getBatchProfiles excludes users who blocked the caller while keeping self and non-blocked users")
    void getBatchProfiles_excludesBlockedUsersForAuthenticatedCaller() {
        UserProfile me = profile("u-me", "me", LocalDate.of(1999, 1, 1), "ROLE_USER");
        UserProfile friend = profile("u-friend", "friend", LocalDate.of(1997, 3, 15), "ROLE_USER");
        UserProfile blocker = profile("u-blocker", "blocker", LocalDate.of(1995, 7, 10), "ROLE_USER");

        when(userProfileRepository.findByUserIdIn(List.of("u-me", "u-friend", "u-blocker")))
                .thenReturn(List.of(me, friend, blocker));
        when(friendshipClient.isBlocked("u-me", "u-friend")).thenReturn(false);
        when(friendshipClient.isBlocked("u-me", "u-blocker")).thenReturn(true);

        List<UserProfileResponse> res = profileService.getBatchProfiles(List.of("u-me", "u-friend", "u-blocker"), "u-me");
        assertThat(res).extracting(UserProfileResponse::userId).containsExactly("u-me", "u-friend");
        assertThat(res.get(0).dob()).isEqualTo(LocalDate.of(1999, 1, 1));
        verify(friendshipClient, never()).isBlocked("u-me", "u-me");
    }

    @Test
    @DisplayName("getProfile rejects locked self-access and caches locked flag in Redis")
    void getProfile_lockedSelfWritesRedisAndThrows() {
        UserProfile locked = profile("u-locked", "locked", null, "ROLE_USER");
        locked.setIsActive(false);
        when(userProfileRepository.findByUserId("u-locked")).thenReturn(Optional.of(locked));
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);

        assertThatThrownBy(() -> profileService.getProfile("u-locked", "u-locked"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.ACCOUNT_LOCKED);

        verify(valueOperations).set(RedisCacheConstants.LOCKED_USER_PREFIX + "u-locked", "true");
    }

    @Test
    @DisplayName("getProfileByUsername normalizes case, sanitizes guest dob, and blocks when TARGET_USER_BLOCKED")
    void getProfileByUsername_policyBranches() {
        assertThatThrownBy(() -> profileService.getProfileByUsername("   ", "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.USER_NOT_FOUND);

        UserProfile alice = profile("u-1", "alice", LocalDate.of(2000, 2, 2), "ROLE_USER");
        when(userProfileRepository.findByUsername("alice")).thenReturn(Optional.of(alice));

        UserProfileResponse guestView = profileService.getProfileByUsername("  ALICE ", null);
        assertThat(guestView.dob()).isNull();

        when(friendshipClient.isBlocked("u-blocked", "u-1")).thenReturn(true);
        assertThatThrownBy(() -> profileService.getProfileByUsername("alice", "u-blocked"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.TARGET_USER_BLOCKED);
    }

    @Test
    @DisplayName("updateAvatar validates input, trims URL, saves, and emits USER_PROFILE_UPDATED outbox event")
    void updateAvatar_validatesAndEmitsOutbox() {
        assertThatThrownBy(() -> profileService.updateAvatar("u-1", new UpdateAvatarRequest("   ")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_REQUEST_BODY);
        assertThatThrownBy(() -> profileService.updateAvatar("u-1", null))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_REQUEST_BODY);

        UserProfile alice = profile("u-1", "alice", null, "ROLE_USER");
        when(userProfileRepository.findByUserId("u-1")).thenReturn(Optional.of(alice));
        when(userProfileRepository.save(alice)).thenReturn(alice);
        when(outboxHelper.buildEvent(any(), anyString(), eq("u-1"), eq(OutboxEventType.USER_PROFILE_UPDATED), any()))
                .thenReturn(new UserOutboxEvent());

        UserProfileResponse updated = profileService.updateAvatar("u-1", new UpdateAvatarRequest("  https://cdn/av.jpg  "));
        assertThat(updated.avatarUrl()).isEqualTo("https://cdn/av.jpg");
        verify(outboxEventRepository).save(any(UserOutboxEvent.class));
    }

    @Test
    @DisplayName("updateCover validates input, trims URL, and throws USER_NOT_FOUND when missing")
    void updateCover_validatesAndTrims() {
        assertThatThrownBy(() -> profileService.updateCover("u-1", new UpdateCoverRequest("")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_REQUEST_BODY);

        when(userProfileRepository.findByUserId("missing")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> profileService.updateCover("missing", new UpdateCoverRequest("https://cdn/c.jpg")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.USER_NOT_FOUND);

        UserProfile alice = profile("u-1", "alice", null, "ROLE_USER");
        when(userProfileRepository.findByUserId("u-1")).thenReturn(Optional.of(alice));
        when(userProfileRepository.save(alice)).thenReturn(alice);

        UserProfileResponse updated = profileService.updateCover("u-1", new UpdateCoverRequest(" https://cdn/c.jpg "));
        assertThat(updated.coverUrl()).isEqualTo("https://cdn/c.jpg");
    }

    @Test
    @DisplayName("updateProfile rejects empty request and clears blank bio to null")
    void updateProfile_emptyAndBlankBioHandling() {
        UpdateProfileRequest empty = new UpdateProfileRequest(null, null, null, null, null, null, null, null);
        assertThatThrownBy(() -> profileService.updateProfile("u-1", empty))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_REQUEST_BODY);

        UserProfile alice = profile("u-1", "alice", null, "ROLE_USER");
        alice.setBio("Old bio");
        when(userProfileRepository.findByUserId("u-1")).thenReturn(Optional.of(alice));
        when(userProfileRepository.save(alice)).thenReturn(alice);
        when(outboxHelper.buildEvent(any(), anyString(), eq("u-1"), eq(OutboxEventType.USER_PROFILE_UPDATED), any()))
                .thenReturn(new UserOutboxEvent());

        UpdateProfileRequest clearBio = new UpdateProfileRequest(null, null, null, null, null, null, null, "   ");
        UserProfileResponse res = profileService.updateProfile("u-1", clearBio);
        assertThat(res.bio()).isNull();
    }
}
