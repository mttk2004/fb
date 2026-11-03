package com.facebookmini.auth.service;

import com.facebookmini.auth.dto.RegisterRequest;
import com.facebookmini.auth.dto.ResetPasswordRequest;
import com.facebookmini.auth.dto.VerifyEmailRequest;
import com.facebookmini.auth.entity.User;
import com.facebookmini.auth.event.AccountRegisteredEvent;
import com.facebookmini.auth.repository.RefreshTokenRepository;
import com.facebookmini.auth.repository.UserRepository;
import com.facebookmini.auth.repository.OutboxEventRepository;
import com.facebookmini.auth.security.GoogleTokenVerifier;
import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceRegistrationEventTest {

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

    @Test
    @DisplayName("register() should normalize username to lowercase (Case-Insensitive)")
    void testRegisterNormalizesUsernameToLowercase() {
        RegisterRequest request = new RegisterRequest("Viet_Anh", "vietanh@example.com", "Password123!", "Viet Anh");

        when(userRepository.findByUsername("viet_anh")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("vietanh@example.com")).thenReturn(Optional.empty());
        when(passwordEncoder.encode(anyString())).thenReturn("hashed-pwd");

        User savedUser = User.builder()
                .id("user-123")
                .username("viet_anh")
                .email("vietanh@example.com")
                .registrationFullName("Viet Anh")
                .isActive(false)
                .build();
        when(userRepository.save(any(User.class))).thenReturn(savedUser);

        authService.register(request);

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(userCaptor.capture());
        assertEquals("viet_anh", userCaptor.getValue().getUsername());
    }

    @Test
    @DisplayName("register() should publish AccountRegisteredEvent upon successful brand new account creation")
    void testRegisterPublishesAccountRegisteredEvent() {
        RegisterRequest request = new RegisterRequest("testuser", "test@example.com", "Password123!", "Test User");

        when(userRepository.findByUsername("testuser")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.empty());
        when(passwordEncoder.encode(anyString())).thenReturn("hashed-pwd");

        User savedUser = User.builder()
                .id("user-123")
                .username("testuser")
                .email("test@example.com")
                .registrationFullName("Test User")
                .isActive(false)
                .build();
        when(userRepository.save(any(User.class))).thenReturn(savedUser);

        authService.register(request);

        ArgumentCaptor<AccountRegisteredEvent> eventCaptor = ArgumentCaptor.forClass(AccountRegisteredEvent.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());

        AccountRegisteredEvent publishedEvent = eventCaptor.getValue();
        assertEquals("test@example.com", publishedEvent.email());
    }

    @Test
    @DisplayName("register() should re-register and update password when same user (same username and email) is unverified")
    void testRegisterSameUserReRegistration() {
        RegisterRequest request = new RegisterRequest("testuser", "test@example.com", "NewPassword123!", "Updated Name");

        User existingUnverifiedUser = User.builder()
                .id("user-123")
                .username("testuser")
                .email("test@example.com")
                .registrationFullName("Old Name")
                .isActive(false)
                .build();

        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(existingUnverifiedUser));
        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(existingUnverifiedUser));
        when(passwordEncoder.encode("NewPassword123!")).thenReturn("new-hashed-pwd");
        when(userRepository.save(existingUnverifiedUser)).thenReturn(existingUnverifiedUser);

        authService.register(request);

        assertEquals("new-hashed-pwd", existingUnverifiedUser.getPasswordHash());
        assertEquals("Updated Name", existingUnverifiedUser.getRegistrationFullName());
        verify(userRepository).save(existingUnverifiedUser);
        verify(eventPublisher).publishEvent(any(AccountRegisteredEvent.class));
    }

    @Test
    @DisplayName("register() should reject when active user with same username exists")
    void testRegisterRejectsWhenUsernameActive() {
        RegisterRequest request = new RegisterRequest("active_user", "new@example.com", "Password123!", "Active User");

        User activeUser = User.builder()
                .id("user-1")
                .username("active_user")
                .email("old@example.com")
                .isActive(true)
                .build();

        when(passwordEncoder.encode(anyString())).thenReturn("pwd");
        when(userRepository.findByUsername("active_user")).thenReturn(Optional.of(activeUser));
        when(userRepository.findByEmail("new@example.com")).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () -> authService.register(request));
        assertEquals(ErrorCode.USERNAME_ALREADY_EXISTS, ex.getErrorCode());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("register() should reject when active user with same email exists")
    void testRegisterRejectsWhenEmailActive() {
        RegisterRequest request = new RegisterRequest("new_user", "active@example.com", "Password123!", "User");

        User activeUser = User.builder()
                .id("user-2")
                .username("existing_user")
                .email("active@example.com")
                .isActive(true)
                .build();

        when(passwordEncoder.encode(anyString())).thenReturn("pwd");
        when(userRepository.findByUsername("new_user")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("active@example.com")).thenReturn(Optional.of(activeUser));

        BusinessException ex = assertThrows(BusinessException.class, () -> authService.register(request));
        assertEquals(ErrorCode.EMAIL_ALREADY_EXISTS, ex.getErrorCode());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("register() should purge expired unverified zombie account (>24h) on-the-fly and allow new registration")
    void testRegisterPurgesExpiredZombieAccount() {
        RegisterRequest request = new RegisterRequest("zombie_user", "new_email@example.com", "Password123!", "New User");

        User zombieUser = User.builder()
                .id("zombie-1")
                .username("zombie_user")
                .email("wrong_typo@example.com")
                .isActive(false)
                .build();
        zombieUser.setCreatedAt(Instant.now().minus(Duration.ofHours(25))); // 25 hours ago (> 24h)

        when(passwordEncoder.encode(anyString())).thenReturn("hashed-pwd");
        when(userRepository.findByUsername("zombie_user")).thenReturn(Optional.of(zombieUser));
        when(userRepository.findByEmail("new_email@example.com")).thenReturn(Optional.empty());

        User savedNewUser = User.builder()
                .id("user-new")
                .username("zombie_user")
                .email("new_email@example.com")
                .isActive(false)
                .build();
        when(userRepository.save(any(User.class))).thenReturn(savedNewUser);

        authService.register(request);

        verify(userRepository).delete(zombieUser);
        verify(userRepository).flush();
        verify(userRepository).save(any(User.class));
        verify(eventPublisher).publishEvent(any(AccountRegisteredEvent.class));
    }

    @Test
    @DisplayName("register() should prevent hijacking when unverified account is within 24h grace period")
    void testRegisterRejectsRecentUnverifiedAccountHijack() {
        RegisterRequest request = new RegisterRequest("held_username", "attacker@example.com", "Password123!", "Attacker");

        User recentUnverifiedUser = User.builder()
                .id("victim-1")
                .username("held_username")
                .email("victim@example.com")
                .isActive(false)
                .build();
        recentUnverifiedUser.setCreatedAt(Instant.now().minus(Duration.ofMinutes(30))); // 30 minutes ago (< 24h)

        when(passwordEncoder.encode(anyString())).thenReturn("hashed-pwd");
        when(userRepository.findByUsername("held_username")).thenReturn(Optional.of(recentUnverifiedUser));
        when(userRepository.findByEmail("attacker@example.com")).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () -> authService.register(request));
        assertEquals(ErrorCode.USERNAME_ALREADY_EXISTS, ex.getErrorCode());
        verify(userRepository, never()).delete(any());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("cleanupUnverifiedAccounts() should call repository delete method with 24h threshold")
    void testCleanupUnverifiedAccounts() {
        when(userRepository.deleteUnverifiedAccountsCreatedBefore(any(Instant.class))).thenReturn(3);

        authService.cleanupUnverifiedAccounts();

        verify(userRepository).deleteUnverifiedAccountsCreatedBefore(any(Instant.class));
    }

    @Test
    @DisplayName("handleAccountRegistered() should generate OTP, save to Redis, and send email")
    void testHandleAccountRegistered() {
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);

        AccountRegisteredEvent event = new AccountRegisteredEvent("test@example.com");
        authService.handleAccountRegistered(event);

        ArgumentCaptor<String> otpCaptor = ArgumentCaptor.forClass(String.class);
        verify(valueOperations).set(
                eq(RedisCacheConstants.ACCOUNT_VERIFY_OTP_PREFIX + "test@example.com"),
                otpCaptor.capture(),
                eq(Duration.ofMinutes(15))
        );
        verify(valueOperations).set(
                eq(RedisCacheConstants.ACCOUNT_VERIFY_COOLDOWN_PREFIX + "test@example.com"),
                eq("1"),
                eq(Duration.ofSeconds(60))
        );
        verify(stringRedisTemplate).delete(RedisCacheConstants.ACCOUNT_VERIFY_ATTEMPTS_PREFIX + "test@example.com");
        verify(emailService).sendAccountVerificationOtp(eq("test@example.com"), eq(otpCaptor.getValue()), eq(15));
        org.junit.jupiter.api.Assertions.assertTrue(otpCaptor.getValue().matches("\\d{6}"));
    }

    @Test
    @DisplayName("handleAccountRegistered() should gracefully catch and log exception if OTP sending fails")
    void testHandleAccountRegistered_catchesExceptionGracefully() {
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        doThrow(new RuntimeException("Mail server connection timeout"))
                .when(emailService).sendAccountVerificationOtp(anyString(), anyString(), anyInt());

        AccountRegisteredEvent event = new AccountRegisteredEvent("fail@example.com");

        org.junit.jupiter.api.Assertions.assertDoesNotThrow(() -> authService.handleAccountRegistered(event));
    }

    @Test
    @DisplayName("verifyEmail() should increment first and block immediately when max attempts exceeded")
    void testVerifyEmailIncrementsFirstAndBlocksWhenExceeded() {
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("auth:verify_email:user@example.com")).thenReturn("123456");
        when(valueOperations.increment("auth:verify_email_attempts:user@example.com")).thenReturn(6L); // > 5

        VerifyEmailRequest request = new VerifyEmailRequest("user@example.com", "999999");

        BusinessException ex = assertThrows(BusinessException.class, () -> authService.verifyEmail(request));
        assertEquals(ErrorCode.OTP_ATTEMPTS_EXCEEDED, ex.getErrorCode());

        verify(stringRedisTemplate).delete("auth:verify_email:user@example.com");
        verify(userRepository, never()).findByEmail(anyString());
    }

    @Test
    @DisplayName("resetPassword() should increment first and block immediately when max attempts exceeded")
    void testResetPasswordIncrementsFirstAndBlocksWhenExceeded() {
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("auth:reset_pwd:user@example.com")).thenReturn("654321");
        when(valueOperations.increment("auth:reset_pwd_attempts:user@example.com")).thenReturn(6L); // > 5

        ResetPasswordRequest request = new ResetPasswordRequest("user@example.com", "000000", "NewPassword123!");

        BusinessException ex = assertThrows(BusinessException.class, () -> authService.resetPassword(request));
        assertEquals(ErrorCode.OTP_ATTEMPTS_EXCEEDED, ex.getErrorCode());

        verify(stringRedisTemplate).delete("auth:reset_pwd:user@example.com");
        verify(userRepository, never()).findByEmail(anyString());
    }

    @Test
    @DisplayName("forgotPassword() should generate 6-digit OTP via CSPRNG, store in Redis, and send email")
    void testForgotPasswordGeneratesSecureOtp() {
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(stringRedisTemplate.hasKey(RedisCacheConstants.PASSWORD_RESET_COOLDOWN_PREFIX + "user@example.com")).thenReturn(false);

        User activeUser = User.builder()
                .id("u1")
                .email("user@example.com")
                .isActive(true)
                .build();
        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(activeUser));

        authService.forgotPassword(new com.facebookmini.auth.dto.ForgotPasswordRequest("user@example.com"));

        ArgumentCaptor<String> otpCaptor = ArgumentCaptor.forClass(String.class);
        verify(valueOperations).set(
                eq(RedisCacheConstants.PASSWORD_RESET_OTP_PREFIX + "user@example.com"),
                otpCaptor.capture(),
                eq(Duration.ofMinutes(15))
        );
        verify(valueOperations).set(
                eq(RedisCacheConstants.PASSWORD_RESET_COOLDOWN_PREFIX + "user@example.com"),
                eq("1"),
                eq(Duration.ofSeconds(60))
        );
        verify(emailService).sendPasswordResetOtp(eq("user@example.com"), eq(otpCaptor.getValue()), eq(15));
        org.junit.jupiter.api.Assertions.assertTrue(otpCaptor.getValue().matches("\\d{6}"));
    }

    @Test
    @DisplayName("forgotPassword() should set cooldown even when user does not exist to prevent enumeration")
    void testForgotPasswordWhenUserDoesNotExistSetsCooldown() {
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(stringRedisTemplate.hasKey(RedisCacheConstants.PASSWORD_RESET_COOLDOWN_PREFIX + "ghost@example.com")).thenReturn(false);
        when(userRepository.findByEmail("ghost@example.com")).thenReturn(Optional.empty());

        authService.forgotPassword(new com.facebookmini.auth.dto.ForgotPasswordRequest("ghost@example.com"));

        // Verify cooldown key is still set to prevent user enumeration
        verify(valueOperations).set(
                eq(RedisCacheConstants.PASSWORD_RESET_COOLDOWN_PREFIX + "ghost@example.com"),
                eq("1"),
                eq(Duration.ofSeconds(60))
        );
        // Verify no OTP or email was generated/sent
        verify(emailService, never()).sendPasswordResetOtp(anyString(), anyString(), anyInt());
    }
}
