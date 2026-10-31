package com.facebookmini.auth.service;

import com.facebookmini.auth.dto.*;
import com.facebookmini.auth.entity.OutboxEvent;
import com.facebookmini.auth.entity.RefreshToken;
import com.facebookmini.auth.entity.User;
import com.facebookmini.auth.repository.OutboxEventRepository;
import com.facebookmini.auth.repository.RefreshTokenRepository;
import com.facebookmini.auth.repository.UserRepository;
import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.security.JwtService;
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

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceCoreTest {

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
                emailService
        );
    }

    @Test
    @DisplayName("login() should succeed when credentials are valid and account is active")
    void testLogin_success() {
        User user = User.builder()
                .id("usr-123")
                .username("john_doe")
                .email("john@example.com")
                .passwordHash("hashed-password")
                .isActive(true)
                .build();

        when(userRepository.findByUsernameOrEmail("john_doe")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("ValidPassword123", "hashed-password")).thenReturn(true);
        when(jwtService.generateToken("usr-123", "john_doe")).thenReturn("mock-access-token");
        when(jwtService.getAccessTokenExpiration()).thenReturn(900000L);
        when(jwtService.getRefreshTokenExpiration()).thenReturn(604800000L);
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        LoginRequest request = new LoginRequest("john_doe", "ValidPassword123");
        AuthResponse response = authService.login(request);

        assertNotNull(response);
        assertEquals("mock-access-token", response.accessToken());
        assertNotNull(response.refreshToken());
        assertEquals(900L, response.expiresIn());
        verify(refreshTokenRepository).save(any(RefreshToken.class));
    }

    @Test
    @DisplayName("login() should throw INVALID_CREDENTIALS when password does not match")
    void testLogin_wrongPassword() {
        User user = User.builder()
                .id("usr-123")
                .username("john_doe")
                .passwordHash("hashed-password")
                .isActive(true)
                .build();

        when(userRepository.findByUsernameOrEmail("john_doe")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("WrongPassword", "hashed-password")).thenReturn(false);

        LoginRequest request = new LoginRequest("john_doe", "WrongPassword");
        BusinessException ex = assertThrows(BusinessException.class, () -> authService.login(request));

        assertEquals(ErrorCode.INVALID_CREDENTIALS, ex.getErrorCode());
        verify(jwtService, never()).generateToken(anyString(), anyString());
    }

    @Test
    @DisplayName("login() should throw INVALID_CREDENTIALS when user does not exist")
    void testLogin_userNotFound() {
        when(userRepository.findByUsernameOrEmail("nonexistent")).thenReturn(Optional.empty());

        LoginRequest request = new LoginRequest("nonexistent", "Password123");
        BusinessException ex = assertThrows(BusinessException.class, () -> authService.login(request));

        assertEquals(ErrorCode.INVALID_CREDENTIALS, ex.getErrorCode());
    }

    @Test
    @DisplayName("login() should throw ACCOUNT_NOT_VERIFIED when user is not active")
    void testLogin_accountNotVerified() {
        User user = User.builder()
                .id("usr-123")
                .username("john_doe")
                .passwordHash("hashed-password")
                .isActive(false)
                .build();

        when(userRepository.findByUsernameOrEmail("john_doe")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("Password123", "hashed-password")).thenReturn(true);

        LoginRequest request = new LoginRequest("john_doe", "Password123");
        BusinessException ex = assertThrows(BusinessException.class, () -> authService.login(request));

        assertEquals(ErrorCode.ACCOUNT_NOT_VERIFIED, ex.getErrorCode());
    }

    @Test
    @DisplayName("verifyEmail() should activate account and trigger user creation outbox event")
    void testVerifyEmail_success() {
        String email = "nam@example.com";
        String otpKey = RedisCacheConstants.ACCOUNT_VERIFY_OTP_PREFIX + email;
        String attemptsKey = RedisCacheConstants.ACCOUNT_VERIFY_ATTEMPTS_PREFIX + email;

        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(otpKey)).thenReturn("123456");
        when(valueOperations.increment(attemptsKey)).thenReturn(1L);

        User user = User.builder()
                .id("usr-1")
                .username("nam_hoang")
                .email(email)
                .registrationFullName("Hoang Nam")
                .isActive(false)
                .build();

        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(outboxHelper.buildEvent(any(), any(), any(), any(OutboxEventType.class), any())).thenReturn(new OutboxEvent());

        authService.verifyEmail(new VerifyEmailRequest(email, "123456"));

        assertTrue(user.getIsActive());
        assertNull(user.getRegistrationFullName());
        verify(userRepository).save(user);
        verify(outboxEventRepository).save(any(OutboxEvent.class));
        verify(eventPublisher).publishEvent(any(Object.class));
        verify(stringRedisTemplate).delete(otpKey);
    }

    @Test
    @DisplayName("verifyEmail() should throw INVALID_VERIFY_OTP when OTP does not match")
    void testVerifyEmail_invalidOtp() {
        String email = "nam@example.com";
        String otpKey = RedisCacheConstants.ACCOUNT_VERIFY_OTP_PREFIX + email;
        String attemptsKey = RedisCacheConstants.ACCOUNT_VERIFY_ATTEMPTS_PREFIX + email;

        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(otpKey)).thenReturn("123456");
        when(valueOperations.increment(attemptsKey)).thenReturn(1L);

        VerifyEmailRequest request = new VerifyEmailRequest(email, "999999");
        BusinessException ex = assertThrows(BusinessException.class, () -> authService.verifyEmail(request));

        assertEquals(ErrorCode.INVALID_VERIFY_OTP, ex.getErrorCode());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("verifyEmail() should throw INVALID_VERIFY_OTP when OTP expired or absent in Redis")
    void testVerifyEmail_expiredOtp() {
        String email = "nam@example.com";
        String otpKey = RedisCacheConstants.ACCOUNT_VERIFY_OTP_PREFIX + email;

        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(otpKey)).thenReturn(null);

        VerifyEmailRequest request = new VerifyEmailRequest(email, "123456");
        BusinessException ex = assertThrows(BusinessException.class, () -> authService.verifyEmail(request));

        assertEquals(ErrorCode.INVALID_VERIFY_OTP, ex.getErrorCode());
    }

    @Test
    @DisplayName("refreshToken() should rotate token and return new AuthResponse")
    void testRefreshToken_success() {
        RefreshToken rt = RefreshToken.builder()
                .id(1L)
                .token("valid-refresh-token")
                .userId("usr-123")
                .revoked(false)
                .expiresAt(Instant.now().plus(7, ChronoUnit.DAYS))
                .build();

        User user = User.builder()
                .id("usr-123")
                .username("john_doe")
                .isActive(true)
                .build();

        when(refreshTokenRepository.findByToken("valid-refresh-token")).thenReturn(Optional.of(rt));
        when(userRepository.findById("usr-123")).thenReturn(Optional.of(user));
        when(jwtService.generateToken("usr-123", "john_doe")).thenReturn("new-access-token");
        when(jwtService.getAccessTokenExpiration()).thenReturn(900000L);
        when(jwtService.getRefreshTokenExpiration()).thenReturn(604800000L);
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse response = authService.refreshToken(new RefreshTokenRequest("valid-refresh-token"));

        assertNotNull(response);
        assertEquals("new-access-token", response.accessToken());
        assertTrue(rt.isRevoked()); // Old token rotated
        verify(refreshTokenRepository, atLeast(2)).save(any(RefreshToken.class));
    }

    @Test
    @DisplayName("refreshToken() should throw REFRESH_TOKEN_EXPIRED when token is expired")
    void testRefreshToken_expired() {
        RefreshToken rt = RefreshToken.builder()
                .id(1L)
                .token("expired-token")
                .userId("usr-123")
                .revoked(false)
                .expiresAt(Instant.now().minus(1, ChronoUnit.HOURS))
                .build();

        when(refreshTokenRepository.findByToken("expired-token")).thenReturn(Optional.of(rt));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> authService.refreshToken(new RefreshTokenRequest("expired-token")));

        assertEquals(ErrorCode.REFRESH_TOKEN_EXPIRED, ex.getErrorCode());
        assertTrue(rt.isRevoked());
        verify(refreshTokenRepository).save(rt);
    }

    @Test
    @DisplayName("refreshToken() should revoke all tokens and throw INVALID_TOKEN on token reuse")
    void testRefreshToken_revokedTokenReuse() {
        RefreshToken rt = RefreshToken.builder()
                .id(1L)
                .token("stolen-revoked-token")
                .userId("usr-victim")
                .revoked(true)
                .expiresAt(Instant.now().plus(1, ChronoUnit.DAYS))
                .build();

        when(refreshTokenRepository.findByToken("stolen-revoked-token")).thenReturn(Optional.of(rt));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> authService.refreshToken(new RefreshTokenRequest("stolen-revoked-token")));

        assertEquals(ErrorCode.INVALID_TOKEN, ex.getErrorCode());
        verify(refreshTokenRepository).revokeAllByUserId(eq("usr-victim"), any(Instant.class));
    }

    @Test
    @DisplayName("logout() should successfully revoke refresh token even when userId is null (expired access token)")
    void testLogout_nullUserId() {
        RefreshToken rt = RefreshToken.builder()
                .id(1L)
                .token("valid-refresh-token")
                .userId("usr-123")
                .revoked(false)
                .build();

        when(refreshTokenRepository.findByToken("valid-refresh-token")).thenReturn(Optional.of(rt));

        authService.logout(null, null, new LogoutRequest("valid-refresh-token"));

        assertTrue(rt.isRevoked());
        verify(refreshTokenRepository).save(rt);
    }

    @Test
    @DisplayName("changePassword() should update password, revoke all refresh tokens, and blacklist access token")
    void testChangePassword_withAuthHeader_success() {
        User user = User.builder()
                .id("usr-123")
                .passwordHash("old-hashed-password")
                .build();

        when(userRepository.findById("usr-123")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("OldPass123", "old-hashed-password")).thenReturn(true);
        when(passwordEncoder.matches("NewPass123", "old-hashed-password")).thenReturn(false);
        when(passwordEncoder.encode("NewPass123")).thenReturn("new-hashed-password");

        io.jsonwebtoken.Claims claims = mock(io.jsonwebtoken.Claims.class);
        when(claims.getExpiration()).thenReturn(new java.util.Date(System.currentTimeMillis() + 600000));
        when(jwtService.extractAllClaims("valid-access-token")).thenReturn(claims);
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);

        ChangePasswordRequest request = new ChangePasswordRequest("OldPass123", "NewPass123");
        authService.changePassword("usr-123", "Bearer valid-access-token", request);

        assertEquals("new-hashed-password", user.getPasswordHash());
        verify(userRepository).save(user);
        verify(refreshTokenRepository).revokeAllByUserId(eq("usr-123"), any(Instant.class));
        verify(valueOperations).set(
                eq(RedisCacheConstants.BLACKLIST_TOKEN_PREFIX + "valid-access-token"),
                eq("revoked"),
                any(java.time.Duration.class)
        );
    }

    @Test
    @DisplayName("changePassword() should throw NEW_PASSWORD_SAME_AS_OLD when new password is same as old")
    void testChangePassword_samePassword() {
        User user = User.builder()
                .id("usr-123")
                .passwordHash("old-hashed-password")
                .build();

        when(userRepository.findById("usr-123")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("SamePassword123", "old-hashed-password")).thenReturn(true);

        ChangePasswordRequest request = new ChangePasswordRequest("SamePassword123", "SamePassword123");

        BusinessException ex = assertThrows(BusinessException.class,
                () -> authService.changePassword("usr-123", "Bearer some-token", request));

        assertEquals(ErrorCode.NEW_PASSWORD_SAME_AS_OLD, ex.getErrorCode());
        verify(userRepository, never()).save(any());
        verify(refreshTokenRepository, never()).revokeAllByUserId(anyString(), any());
    }
}
