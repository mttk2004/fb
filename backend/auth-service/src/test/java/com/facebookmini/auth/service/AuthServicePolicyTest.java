package com.facebookmini.auth.service;

import com.facebookmini.auth.dto.*;
import com.facebookmini.auth.entity.OutboxEvent;
import com.facebookmini.auth.entity.RefreshToken;
import com.facebookmini.auth.entity.User;
import com.facebookmini.auth.repository.OutboxEventRepository;
import com.facebookmini.auth.repository.RefreshTokenRepository;
import com.facebookmini.auth.repository.UserRepository;
import com.facebookmini.auth.security.GoogleTokenVerifier;
import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.security.JwtService;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import io.jsonwebtoken.ExpiredJwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServicePolicyTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private JwtService jwtService;
    @Mock
    private OutboxEventRepository outboxEventRepository;
    @Mock
    private OutboxEventPublisherHelper outboxHelper;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private StringRedisTemplate stringRedisTemplate;
    @Mock
    private ValueOperations<String, String> valueOperations;
    @Mock
    private EmailService emailService;
    @Mock
    private GoogleTokenVerifier googleTokenVerifier;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                userRepository,
                refreshTokenRepository,
                passwordEncoder,
                jwtService,
                outboxEventRepository,
                outboxHelper,
                eventPublisher,
                stringRedisTemplate,
                emailService,
                googleTokenVerifier
        );
    }

    private GoogleIdToken.Payload googlePayload(String sub, String email, String name) {
        GoogleIdToken.Payload payload = new GoogleIdToken.Payload();
        payload.setSubject(sub);
        payload.setEmail(email);
        payload.setEmailVerified(true);
        if (name != null) {
            payload.set("name", name);
        }
        return payload;
    }

    @Test
    @DisplayName("P1: loginWithGoogle() must NOT unlock an admin-locked local account (registrationFullName == null)")
    void loginWithGoogle_shouldRejectAdminLockedLocalAccountByEmail() {
        when(googleTokenVerifier.verify("g-token"))
                .thenReturn(googlePayload("sub-1", "locked@example.com", "Locked User"));
        when(userRepository.findByAuthProviderAndProviderId("GOOGLE", "sub-1"))
                .thenReturn(Optional.empty());

        User lockedUser = User.builder()
                .id("usr-locked")
                .username("locked_user")
                .email("locked@example.com")
                .isActive(false)
                .registrationFullName(null)
                .authProvider("LOCAL")
                .build();
        when(userRepository.findByEmail("locked@example.com")).thenReturn(Optional.of(lockedUser));
        when(stringRedisTemplate.hasKey(RedisCacheConstants.LOCKED_USER_PREFIX + "usr-locked")).thenReturn(false);

        assertThatThrownBy(() -> authService.loginWithGoogle(new GoogleLoginRequest("g-token")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.ACCOUNT_LOCKED);

        assertThat(lockedUser.getIsActive()).isFalse();
        assertThat(lockedUser.getAuthProvider()).isEqualTo("LOCAL");
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("P1: loginWithGoogle() must reject account marked locked in Redis even if registrationFullName is set")
    void loginWithGoogle_shouldRejectRedisLockedAccount() {
        when(googleTokenVerifier.verify("g-token"))
                .thenReturn(googlePayload("sub-2", "banned@example.com", "Banned"));
        when(userRepository.findByAuthProviderAndProviderId("GOOGLE", "sub-2"))
                .thenReturn(Optional.empty());

        User bannedUser = User.builder()
                .id("usr-banned")
                .username("banned_user")
                .email("banned@example.com")
                .isActive(false)
                .registrationFullName("Banned Name")
                .authProvider("LOCAL")
                .build();
        when(userRepository.findByEmail("banned@example.com")).thenReturn(Optional.of(bannedUser));
        when(stringRedisTemplate.hasKey(RedisCacheConstants.LOCKED_USER_PREFIX + "usr-banned")).thenReturn(true);

        assertThatThrownBy(() -> authService.loginWithGoogle(new GoogleLoginRequest("g-token")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.ACCOUNT_LOCKED);

        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("loginWithGoogle() handles missing claims, locked existing provider user, and username collision")
    void loginWithGoogle_edgeCases() {
        when(googleTokenVerifier.verify("no-email")).thenReturn(googlePayload("sub-x", "  ", "No Email"));
        assertThatThrownBy(() -> authService.loginWithGoogle(new GoogleLoginRequest("no-email")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.GOOGLE_AUTH_FAILED);

        User lockedGoogleUser = User.builder()
                .id("usr-g-locked")
                .username("g_locked")
                .isActive(false)
                .authProvider("GOOGLE")
                .providerId("sub-locked")
                .build();
        when(googleTokenVerifier.verify("locked-g")).thenReturn(googlePayload("sub-locked", "g@example.com", "G"));
        when(userRepository.findByAuthProviderAndProviderId("GOOGLE", "sub-locked"))
                .thenReturn(Optional.of(lockedGoogleUser));

        assertThatThrownBy(() -> authService.loginWithGoogle(new GoogleLoginRequest("locked-g")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.ACCOUNT_LOCKED);

        // Special-char email prefix falls back to "user" and resolves collision to "user1"
        when(googleTokenVerifier.verify("special")).thenReturn(googlePayload("sub-sp", "...@gmail.com", null));
        when(userRepository.findByAuthProviderAndProviderId("GOOGLE", "sub-sp")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("...@gmail.com")).thenReturn(Optional.empty());
        when(userRepository.existsByUsername("user")).thenReturn(true);
        when(userRepository.existsByUsername("user1")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId("usr-sp");
            return u;
        });
        when(outboxHelper.buildEvent(any(), anyString(), anyString(), any(OutboxEventType.class), any()))
                .thenReturn(new OutboxEvent());
        when(jwtService.generateToken("usr-sp", "user1", "ROLE_USER")).thenReturn("tok-sp");
        when(jwtService.getAccessTokenExpiration()).thenReturn(900000L);
        when(jwtService.getRefreshTokenExpiration()).thenReturn(604800000L);
        when(refreshTokenRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse res = authService.loginWithGoogle(new GoogleLoginRequest("special"));
        assertThat(res.accessToken()).isEqualTo("tok-sp");
    }

    @Test
    @DisplayName("P1: updateUserStatusInternal() forbids locking ROLE_ADMIN accounts")
    void updateUserStatusInternal_shouldForbidLockingAdmin() {
        User admin = User.builder()
                .id("admin-system-id")
                .username("admin")
                .role("ROLE_ADMIN")
                .isActive(true)
                .build();
        when(userRepository.findById("admin-system-id")).thenReturn(Optional.of(admin));

        assertThatThrownBy(() -> authService.updateUserStatusInternal("admin-system-id", false))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FORBIDDEN);

        assertThat(admin.getIsActive()).isTrue();
        verify(userRepository, never()).save(any());
        verify(refreshTokenRepository, never()).revokeAllByUserId(anyString(), any());
        verifyNoInteractions(stringRedisTemplate);
    }

    @Test
    @DisplayName("updateUserStatusInternal() locks and unlocks regular users and syncs Redis & refresh tokens")
    void updateUserStatusInternal_lockAndUnlockUser() {
        User user = User.builder()
                .id("usr-10")
                .username("alice")
                .role("ROLE_USER")
                .isActive(true)
                .build();
        when(userRepository.findById("usr-10")).thenReturn(Optional.of(user));
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);

        authService.updateUserStatusInternal("usr-10", false);
        assertThat(user.getIsActive()).isFalse();
        verify(refreshTokenRepository).revokeAllByUserId(eq("usr-10"), any(Instant.class));
        verify(valueOperations).set(RedisCacheConstants.LOCKED_USER_PREFIX + "usr-10", "true");

        authService.updateUserStatusInternal("usr-10", true);
        assertThat(user.getIsActive()).isTrue();
        verify(stringRedisTemplate).delete(RedisCacheConstants.LOCKED_USER_PREFIX + "usr-10");
    }

    @Test
    @DisplayName("logout() blocks BOLA/IDOR attempt to revoke another user's refresh token")
    void logout_shouldRejectRevokingOtherUsersRefreshToken() {
        RefreshToken victimsToken = RefreshToken.builder()
                .token("victim-rt")
                .userId("usr-victim")
                .revoked(false)
                .build();
        when(refreshTokenRepository.findByToken("victim-rt")).thenReturn(Optional.of(victimsToken));

        assertThatThrownBy(() -> authService.logout("usr-attacker", null, new LogoutRequest("victim-rt")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FORBIDDEN);

        assertThat(victimsToken.isRevoked()).isFalse();
        verify(refreshTokenRepository, never()).save(any());
    }

    @Test
    @DisplayName("logout() ignores already-revoked token and handles expired/malformed access token gracefully")
    void logout_alreadyRevokedAndExpiredAccessToken() {
        RefreshToken revoked = RefreshToken.builder()
                .token("already-revoked")
                .userId("usr-1")
                .revoked(true)
                .build();
        when(refreshTokenRepository.findByToken("already-revoked")).thenReturn(Optional.of(revoked));
        when(jwtService.extractAllClaims("exp-tok")).thenThrow(new ExpiredJwtException(null, null, "expired"));

        authService.logout("usr-1", "Bearer exp-tok", new LogoutRequest("already-revoked"));
        verify(refreshTokenRepository, never()).save(any());
        verifyNoInteractions(stringRedisTemplate);

        when(jwtService.extractAllClaims("bad-tok")).thenThrow(new RuntimeException("malformed"));
        authService.logout("Bearer bad-tok", null);
        verifyNoInteractions(stringRedisTemplate);
    }

    @Test
    @DisplayName("getSecurityInfo() returns provider & hasPassword accurately for LOCAL and GOOGLE users")
    void getSecurityInfo_returnsExpectedMetadata() {
        User googleUser = User.builder()
                .id("usr-g")
                .email("g@example.com")
                .authProvider("GOOGLE")
                .passwordHash(null)
                .build();
        when(userRepository.findById("usr-g")).thenReturn(Optional.of(googleUser));

        AuthSecurityInfoResponse info = authService.getSecurityInfo("usr-g");
        assertThat(info.authProvider()).isEqualTo("GOOGLE");
        assertThat(info.hasPassword()).isFalse();
        assertThat(info.email()).isEqualTo("g@example.com");

        User localUser = User.builder()
                .id("usr-l")
                .email("l@example.com")
                .authProvider(null)
                .passwordHash("hash")
                .build();
        when(userRepository.findById("usr-l")).thenReturn(Optional.of(localUser));
        AuthSecurityInfoResponse localInfo = authService.getSecurityInfo("usr-l");
        assertThat(localInfo.authProvider()).isEqualTo("LOCAL");
        assertThat(localInfo.hasPassword()).isTrue();
    }

    @Test
    @DisplayName("changePassword() blocks OAuth accounts without password and wrong old passwords")
    void changePassword_blocksOAuthAndWrongOldPassword() {
        User oauthUser = User.builder().id("usr-g").passwordHash(null).build();
        when(userRepository.findById("usr-g")).thenReturn(Optional.of(oauthUser));

        assertThatThrownBy(() -> authService.changePassword("usr-g", new ChangePasswordRequest("OldPass1", "NewPass12")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.OAUTH_ACCOUNT_CANNOT_CHANGE_PASSWORD);

        User localUser = User.builder().id("usr-l").passwordHash("hashed").build();
        when(userRepository.findById("usr-l")).thenReturn(Optional.of(localUser));
        when(passwordEncoder.matches("WrongOld1", "hashed")).thenReturn(false);

        assertThatThrownBy(() -> authService.changePassword("usr-l", new ChangePasswordRequest("WrongOld1", "NewPass12")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_CREDENTIALS);
    }

    @Test
    @DisplayName("forgotPassword() enforces cooldown, prevents user enumeration, rejects locked users, sends OTP")
    void forgotPassword_policyBranches() {
        String email = "alice@example.com";
        String cooldownKey = RedisCacheConstants.PASSWORD_RESET_COOLDOWN_PREFIX + email;

        when(stringRedisTemplate.hasKey(cooldownKey)).thenReturn(true);
        assertThatThrownBy(() -> authService.forgotPassword(new ForgotPasswordRequest(email)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.OTP_COOLDOWN);

        when(stringRedisTemplate.hasKey(cooldownKey)).thenReturn(false);
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(userRepository.findByEmail(email)).thenReturn(Optional.empty());
        authService.forgotPassword(new ForgotPasswordRequest("  ALICE@EXAMPLE.COM "));
        verify(emailService, never()).sendPasswordResetOtp(anyString(), anyString(), anyInt());
        verify(valueOperations).set(eq(cooldownKey), eq("1"), eq(Duration.ofSeconds(60)));

        User locked = User.builder().id("u-1").email(email).isActive(false).build();
        when(userRepository.findByEmail(email)).thenReturn(Optional.of(locked));
        assertThatThrownBy(() -> authService.forgotPassword(new ForgotPasswordRequest(email)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.ACCOUNT_LOCKED);

        User active = User.builder().id("u-1").email(email).isActive(true).build();
        when(userRepository.findByEmail(email)).thenReturn(Optional.of(active));
        authService.forgotPassword(new ForgotPasswordRequest(email));
        verify(emailService).sendPasswordResetOtp(eq(email), matches("^[0-9]{6}$"), eq(15));
    }

    @Test
    @DisplayName("resetPassword() enforces brute-force OTP limit (deletes OTP on 5th failure) and succeeds cleanly")
    void resetPassword_bruteForceAndSuccess() {
        String email = "bob@example.com";
        String otpKey = RedisCacheConstants.PASSWORD_RESET_OTP_PREFIX + email;
        String attemptsKey = RedisCacheConstants.PASSWORD_RESET_ATTEMPTS_PREFIX + email;
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);

        when(valueOperations.get(otpKey)).thenReturn("654321");
        when(valueOperations.increment(attemptsKey)).thenReturn(5L);

        assertThatThrownBy(() -> authService.resetPassword(new ResetPasswordRequest(email, "000000", "NewPass123")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.OTP_ATTEMPTS_EXCEEDED);
        verify(stringRedisTemplate).delete(otpKey);

        User active = User.builder().id("u-bob").email(email).isActive(true).passwordHash("old-hash").build();
        when(valueOperations.increment(attemptsKey)).thenReturn(1L);
        when(userRepository.findByEmail(email)).thenReturn(Optional.of(active));
        when(passwordEncoder.matches("NewPass123", "old-hash")).thenReturn(false);
        when(passwordEncoder.encode("NewPass123")).thenReturn("new-hash");

        authService.resetPassword(new ResetPasswordRequest(email, "654321", "NewPass123"));
        assertThat(active.getPasswordHash()).isEqualTo("new-hash");
        verify(stringRedisTemplate).expire(eq(attemptsKey), eq(Duration.ofMinutes(15)));
        verify(refreshTokenRepository).revokeAllByUserId(eq("u-bob"), any(Instant.class));
    }

    @Test
    @DisplayName("verifyEmail() deletes OTP at max attempts; resendVerification() & cleanup jobs enforce policies")
    void verifyEmailBruteForceResendAndCleanup() {
        String email = "carol@example.com";
        String otpKey = RedisCacheConstants.ACCOUNT_VERIFY_OTP_PREFIX + email;
        String attemptsKey = RedisCacheConstants.ACCOUNT_VERIFY_ATTEMPTS_PREFIX + email;
        String cooldownKey = RedisCacheConstants.ACCOUNT_VERIFY_COOLDOWN_PREFIX + email;

        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(otpKey)).thenReturn("112233");
        when(valueOperations.increment(attemptsKey)).thenReturn(5L);

        assertThatThrownBy(() -> authService.verifyEmail(new VerifyEmailRequest(email, "999999")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.OTP_ATTEMPTS_EXCEEDED);
        verify(stringRedisTemplate).delete(otpKey);

        when(stringRedisTemplate.hasKey(cooldownKey)).thenReturn(false);
        when(userRepository.findByEmail(email)).thenReturn(Optional.of(User.builder().email(email).isActive(true).build()));
        assertThatThrownBy(() -> authService.resendVerification(new ResendVerificationRequest(email)))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.ACCOUNT_ALREADY_VERIFIED);

        when(refreshTokenRepository.deleteExpiredOrRevokedTokens(any(Instant.class))).thenReturn(3);
        when(userRepository.deleteUnverifiedAccountsCreatedBefore(any(Instant.class))).thenReturn(2);
        authService.cleanupExpiredTokens();
        authService.cleanupUnverifiedAccounts();
        verify(refreshTokenRepository).deleteExpiredOrRevokedTokens(any(Instant.class));
        verify(userRepository).deleteUnverifiedAccountsCreatedBefore(any(Instant.class));
    }
}
