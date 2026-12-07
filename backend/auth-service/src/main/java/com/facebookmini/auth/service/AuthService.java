package com.facebookmini.auth.service;

import com.facebookmini.auth.dto.AuthResponse;
import com.facebookmini.auth.dto.AuthSecurityInfoResponse;
import com.facebookmini.auth.dto.ChangePasswordRequest;
import com.facebookmini.auth.dto.ForgotPasswordRequest;
import com.facebookmini.auth.dto.GoogleLoginRequest;
import com.facebookmini.auth.dto.LoginRequest;
import com.facebookmini.auth.dto.LogoutRequest;
import com.facebookmini.auth.dto.RefreshTokenRequest;
import com.facebookmini.auth.dto.RegisterRequest;
import com.facebookmini.auth.dto.ResendVerificationRequest;
import com.facebookmini.auth.dto.ResetPasswordRequest;
import com.facebookmini.auth.dto.VerifyEmailRequest;
import com.facebookmini.auth.entity.OutboxEvent;
import com.facebookmini.auth.entity.RefreshToken;
import com.facebookmini.auth.entity.User;
import com.facebookmini.auth.repository.OutboxEventRepository;
import com.facebookmini.auth.repository.RefreshTokenRepository;
import com.facebookmini.auth.repository.UserRepository;
import com.facebookmini.auth.security.GoogleTokenVerifier;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.facebookmini.common.constant.AggregateTypeConstants;
import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.constant.ScheduleConstants;
import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.event.UserRegisteredEvent;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.facebookmini.common.security.JwtService;
import io.jsonwebtoken.Claims;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.facebookmini.auth.event.AccountRegisteredEvent;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuthService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final String BLACKLIST_TOKEN_PREFIX = RedisCacheConstants.BLACKLIST_TOKEN_PREFIX;
    private static final String BLACKLIST_REVOKED_VALUE = "revoked";
    private static final Duration OTP_EXPIRATION = Duration.ofMinutes(15);
    private static final int OTP_EXPIRATION_MINUTES = 15;
    private static final Duration OTP_COOLDOWN = Duration.ofSeconds(60);
    private static final Duration OTP_ATTEMPTS_TTL = Duration.ofMinutes(15);
    private static final int OTP_BOUND = 1_000_000;
    private static final String OTP_FORMAT = "%06d";
    private static final long MILLIS_PER_SECOND = 1000L;
    private static final Duration UNVERIFIED_ACCOUNT_EXPIRATION = Duration.ofHours(24);

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final OutboxEventRepository outboxEventRepository;
    private final OutboxEventPublisherHelper outboxHelper;
    private final ApplicationEventPublisher eventPublisher;
    private final StringRedisTemplate stringRedisTemplate;
    private final EmailService emailService;
    private final GoogleTokenVerifier googleTokenVerifier;

    @Value("${application.security.reset-password.max-attempts:5}")
    private int maxOtpAttempts = 5;

    @Transactional
    public void register(RegisterRequest request) {
        log.info("Bắt đầu xử lý đăng ký cho username: {}", request.username());

        // 1. Chuẩn hóa email và username để đảm bảo tính nhất quán (Case-insensitive theo RFC 5321 & chuẩn mạng xã hội)
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        String normalizedUsername = request.username().trim().toLowerCase(Locale.ROOT);

        // 2. Mã hóa mật khẩu
        String hashedPassword = passwordEncoder.encode(request.password());

        Instant now = Instant.now();
        Instant expiryThreshold = now.minus(UNVERIFIED_ACCOUNT_EXPIRATION);

        Optional<User> existingByUsername = userRepository.findByUsername(normalizedUsername);
        Optional<User> existingByEmail = userRepository.findByEmail(normalizedEmail);

        // 3. Nếu username hoặc email đã tồn tại VÀ ĐÃ KÍCH HOẠT -> Chặn trùng lặp
        if (existingByUsername.isPresent() && Boolean.TRUE.equals(existingByUsername.get().getIsActive())) {
            throw new BusinessException(ErrorCode.USERNAME_ALREADY_EXISTS);
        }
        if (existingByEmail.isPresent() && Boolean.TRUE.equals(existingByEmail.get().getIsActive())) {
            throw new BusinessException(ErrorCode.EMAIL_ALREADY_EXISTS);
        }

        // 4. Trường hợp ĐĂNG KÝ LẠI CHÍNH CHỦ: Cùng username VÀ cùng email (chưa kích hoạt)
        if (existingByUsername.isPresent() && existingByEmail.isPresent()
                && existingByUsername.get().getId().equals(existingByEmail.get().getId())) {
            User sameUser = existingByUsername.get();
            sameUser.setPasswordHash(hashedPassword);
            sameUser.setRegistrationFullName(request.fullName().trim());
            User savedUser = userRepository.save(sameUser);
            eventPublisher.publishEvent(new AccountRegisteredEvent(savedUser.getEmail()));
            log.info("Đăng ký lại tài khoản chưa kích hoạt thành công cho username: {}, email: {}. Đã gửi lại mã OTP.",
                    savedUser.getUsername(), savedUser.getEmail());
            return;
        }

        // 5. Dọn dẹp tài khoản chưa kích hoạt đã QUÁ HẠN (> 24h) của username hoặc email
        boolean needFlush = false;
        if (existingByUsername.isPresent()) {
            User userWithUsername = existingByUsername.get();
            if (userWithUsername.getCreatedAt() != null && userWithUsername.getCreatedAt().isBefore(expiryThreshold)) {
                log.info("Dọn dẹp tài khoản chưa kích hoạt quá hạn cho username: {}", normalizedUsername);
                userRepository.delete(userWithUsername);
                existingByUsername = Optional.empty();
                needFlush = true;
            }
        }

        if (existingByEmail.isPresent()) {
            User userWithEmail = existingByEmail.get();
            if (userWithEmail.getCreatedAt() != null && userWithEmail.getCreatedAt().isBefore(expiryThreshold)) {
                log.info("Dọn dẹp tài khoản chưa kích hoạt quá hạn cho email: {}", normalizedEmail);
                userRepository.delete(userWithEmail);
                existingByEmail = Optional.empty();
                needFlush = true;
            }
        }

        if (needFlush) {
            userRepository.flush();
        }

        // 6. Nếu sau khi dọn dẹp quá hạn mà vẫn còn tài khoản chưa kích hoạt TRONG HẠN (< 24h) -> Chặn để chống chiếm đoạt
        if (existingByUsername.isPresent()) {
            throw new BusinessException(ErrorCode.USERNAME_ALREADY_EXISTS);
        }
        if (existingByEmail.isPresent()) {
            throw new BusinessException(ErrorCode.EMAIL_ALREADY_EXISTS);
        }

        // 7. Tạo Entity mới từ DTO với trạng thái chưa kích hoạt (chờ xác thực email)
        User newUser = User.builder()
                .username(normalizedUsername)
                .email(normalizedEmail)
                .passwordHash(hashedPassword)
                .registrationFullName(request.fullName().trim())
                .isActive(false)
                .build();

        // 8. Lưu vào Database (đảm bảo họ tên đăng ký được lưu trữ bền vững theo giao dịch ACID)
        User user = userRepository.save(newUser);

        // 9. Kích hoạt Domain Event gửi mã OTP kích hoạt tài khoản SAU KHI Transaction DB đã commit thành công
        // (Giải phóng kết nối HikariCP ngay lập tức, ngăn ngừa Connection Starvation và Dual-write Partial Failure)
        eventPublisher.publishEvent(new AccountRegisteredEvent(user.getEmail()));

        log.info("Đăng ký thành công cho username: {}, email: {}. Đã kích hoạt gửi mã OTP kích hoạt.",
                user.getUsername(), user.getEmail());
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        String loginIdentifier = request.username().trim();
        log.info("Xử lý đăng nhập cho tài khoản: {}", loginIdentifier);

        // 1. Tìm user trong DB theo username hoặc email (Trả về INVALID_CREDENTIALS để chống User Enumeration)
        User user = userRepository.findByUsernameOrEmail(loginIdentifier)
                .orElseThrow(() -> new BusinessException(ErrorCode.INVALID_CREDENTIALS));

        // 2. So sánh mật khẩu (Mật khẩu người dùng nhập vs Mật khẩu đã băm trong DB)
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BusinessException(ErrorCode.INVALID_CREDENTIALS);
        }

        // 3. Kiểm tra user đã kích hoạt tài khoản qua email chưa hoặc đã bị khóa
        if (!Boolean.TRUE.equals(user.getIsActive())) {
            Boolean isLocked = stringRedisTemplate.hasKey(RedisCacheConstants.LOCKED_USER_PREFIX + user.getId());
            if (Boolean.TRUE.equals(isLocked) || user.getRegistrationFullName() == null) {
                throw new BusinessException(ErrorCode.ACCOUNT_LOCKED);
            }
            throw new BusinessException(ErrorCode.ACCOUNT_NOT_VERIFIED);
        }

        // 4. Sinh cặp token: Access Token (ngắn hạn) + Refresh Token (dài hạn)
        String accessToken = jwtService.generateToken(user.getId(), user.getUsername(), user.getRole());
        String refreshToken = createAndSaveRefreshToken(user.getId());

        log.info("Đăng nhập thành công cho username: {}", request.username());

        return AuthResponse.of(accessToken, refreshToken, jwtService.getAccessTokenExpiration() / MILLIS_PER_SECOND);
    }

    @Transactional
    public AuthResponse loginWithGoogle(GoogleLoginRequest request) {
        log.info("Bắt đầu xử lý đăng nhập qua Google");

        GoogleIdToken.Payload payload = googleTokenVerifier.verify(request.idToken());
        if (payload == null) {
            throw new BusinessException(ErrorCode.GOOGLE_AUTH_FAILED);
        }

        String googleSub = payload.getSubject();
        String email = payload.getEmail();
        String name = (String) payload.get("name");

        if (email == null || email.isBlank() || googleSub == null || googleSub.isBlank()) {
            throw new BusinessException(ErrorCode.GOOGLE_AUTH_FAILED);
        }

        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);

        // 1. Tìm kiếm người dùng theo Google Provider ID hoặc Email
        Optional<User> userByProvider = userRepository.findByAuthProviderAndProviderId("GOOGLE", googleSub);
        User user;

        if (userByProvider.isPresent()) {
            user = userByProvider.get();
        } else {
            Optional<User> userByEmail = userRepository.findByEmail(normalizedEmail);
            if (userByEmail.isPresent()) {
                // Người dùng đã có tài khoản theo email -> Liên kết tài khoản với Google
                user = userByEmail.get();
                // Không cho phép tài khoản đã bị quản trị viên khóa tự mở khóa qua Google OAuth
                if (!Boolean.TRUE.equals(user.getIsActive())) {
                    Boolean isLocked = stringRedisTemplate.hasKey(RedisCacheConstants.LOCKED_USER_PREFIX + user.getId());
                    if (Boolean.TRUE.equals(isLocked) || user.getRegistrationFullName() == null) {
                        log.warn("Từ chối liên kết Google cho tài khoản đã bị khóa: userId={}", user.getId());
                        throw new BusinessException(ErrorCode.ACCOUNT_LOCKED);
                    }
                }
                user.setAuthProvider("GOOGLE");
                user.setProviderId(googleSub);
                user.setIsActive(true); // Kích hoạt tài khoản chưa xác thực vì Google đã xác thực email
                user = userRepository.save(user);
                log.info("Đã liên kết tài khoản email {} với Google sub {}", normalizedEmail, googleSub);
            } else {
                // Người dùng hoàn toàn mới -> Tự động sinh username và tạo tài khoản
                String generatedUsername = generateUniqueUsername(normalizedEmail);
                String fullName = (name != null && !name.isBlank()) ? name.trim() : generatedUsername;

                User newUser = User.builder()
                        .username(generatedUsername)
                        .email(normalizedEmail)
                        .passwordHash(null)
                        .authProvider("GOOGLE")
                        .providerId(googleSub)
                        .isActive(true)
                        .build();

                user = userRepository.save(newUser);
                log.info("Đã tạo tài khoản mới qua Google cho email: {}, username: {}", normalizedEmail, generatedUsername);

                // Kích hoạt Domain Event tạo UserProfile bên user-service qua Kafka Outbox
                var event = new UserRegisteredEvent(
                        user.getId(),
                        user.getUsername(),
                        user.getEmail(),
                        fullName
                );
                OutboxEvent outbox = outboxHelper.buildEvent(
                        new OutboxEvent(),
                        AggregateTypeConstants.USER,
                        user.getId(),
                        OutboxEventType.USER_REGISTERED,
                        event
                );
                outboxEventRepository.save(outbox);
                eventPublisher.publishEvent(new OutboxTriggerEvent(AggregateTypeConstants.USER, user.getId()));
            }
        }

        if (!Boolean.TRUE.equals(user.getIsActive())) {
            throw new BusinessException(ErrorCode.ACCOUNT_LOCKED);
        }

        // 2. Sinh cặp token: Access Token + Refresh Token nội bộ
        String accessToken = jwtService.generateToken(user.getId(), user.getUsername(), user.getRole());
        String refreshToken = createAndSaveRefreshToken(user.getId());

        log.info("Đăng nhập Google thành công cho userId: {}, username: {}", user.getId(), user.getUsername());
        return AuthResponse.of(accessToken, refreshToken, jwtService.getAccessTokenExpiration() / MILLIS_PER_SECOND);
    }

    private String generateUniqueUsername(String email) {
        String base = email.split("@")[0].replaceAll("[^a-zA-Z0-9_]", "").toLowerCase(Locale.ROOT);
        if (base.isBlank()) {
            base = "user";
        }
        if (base.length() > 30) {
            base = base.substring(0, 30);
        }

        String candidate = base;
        int suffix = 1;
        while (userRepository.existsByUsername(candidate)) {
            candidate = base + suffix;
            suffix++;
        }
        return candidate;
    }

    @Transactional(noRollbackFor = BusinessException.class)
    public AuthResponse refreshToken(RefreshTokenRequest request) {
        log.info("Bắt đầu xử lý cấp mới token qua refresh token");

        RefreshToken rt = refreshTokenRepository.findByToken(request.refreshToken())
                .orElseThrow(() -> new BusinessException(ErrorCode.INVALID_TOKEN));

        // Phát hiện tái sử dụng Token đã bị thu hồi (OWASP Token Reuse Detection)
        if (rt.isRevoked()) {
            log.warn("Cảnh báo bảo mật: Phát hiện sử dụng lại Refresh Token đã bị thu hồi của userId={}. Tiến hành thu hồi toàn bộ token!", rt.getUserId());
            refreshTokenRepository.revokeAllByUserId(rt.getUserId(), Instant.now());
            throw new BusinessException(ErrorCode.INVALID_TOKEN);
        }

        // Kiểm tra thời hạn refresh token
        if (rt.getExpiresAt().isBefore(Instant.now())) {
            rt.setRevoked(true);
            rt.setRevokedAt(Instant.now());
            refreshTokenRepository.save(rt);
            throw new BusinessException(ErrorCode.REFRESH_TOKEN_EXPIRED);
        }

        // Kiểm tra trạng thái tài khoản
        User user = userRepository.findById(rt.getUserId())
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));
        if (!user.getIsActive()) {
            throw new BusinessException(ErrorCode.ACCOUNT_LOCKED);
        }

        // Thực hiện Refresh Token Rotation (RTR): Thu hồi token cũ và sinh cặp token mới
        rt.setRevoked(true);
        rt.setRevokedAt(Instant.now());
        refreshTokenRepository.save(rt);

        String newAccessToken = jwtService.generateToken(user.getId(), user.getUsername(), user.getRole());
        String newRefreshToken = createAndSaveRefreshToken(user.getId());

        log.info("Cấp mới token thành công cho userId: {}", user.getId());

        return AuthResponse.of(newAccessToken, newRefreshToken, jwtService.getAccessTokenExpiration() / MILLIS_PER_SECOND);
    }

    @Transactional
    public void logout(LogoutRequest request) {
        logout(null, null, request);
    }

    @Transactional
    public void logout(String authHeader, LogoutRequest request) {
        logout(null, authHeader, request);
    }

    @Transactional
    public void logout(String userId, String authHeader, LogoutRequest request) {
        log.info("Bắt đầu xử lý đăng xuất cho userId: {}", userId);
        if (request != null && request.refreshToken() != null && !request.refreshToken().isBlank()) {
            refreshTokenRepository.findByToken(request.refreshToken()).ifPresent(rt -> {
                // Kiểm tra quyền sở hữu refresh token (Chống lỗ hổng BOLA/IDOR và DoS phiên làm việc)
                if (userId != null && !userId.isBlank() && !rt.getUserId().equals(userId)) {
                    log.warn("Cảnh báo bảo mật: User {} cố ý thu hồi refresh token của User {}", userId, rt.getUserId());
                    throw new BusinessException(ErrorCode.FORBIDDEN);
                }
                if (!rt.isRevoked()) {
                    rt.setRevoked(true);
                    rt.setRevokedAt(Instant.now());
                    refreshTokenRepository.save(rt);
                    log.info("Đã thu hồi refresh token của userId: {}", rt.getUserId());
                }
            });
        }

        blacklistAccessToken(authHeader);
    }

    private void blacklistAccessToken(String authHeader) {
        if (authHeader == null || !authHeader.startsWith(SecurityConstants.BEARER_TOKEN_PREFIX)) {
            return;
        }

        String token = authHeader.substring(SecurityConstants.BEARER_TOKEN_PREFIX.length());
        try {
            Claims claims = jwtService.extractAllClaims(token);
            long remainingTime = claims.getExpiration().getTime() - System.currentTimeMillis();
            if (remainingTime > 0) {
                stringRedisTemplate.opsForValue().set(
                        BLACKLIST_TOKEN_PREFIX + token,
                        BLACKLIST_REVOKED_VALUE,
                        Duration.ofMillis(remainingTime)
                );
                log.info("Đã đưa access token vào Redis Blacklist với TTL: {} ms", remainingTime);
            }
        } catch (io.jsonwebtoken.ExpiredJwtException e) {
            log.debug("Access token đã hết hạn tự nhiên, không cần đưa vào Blacklist");
        } catch (Exception e) {
            log.warn("Không thể đưa access token vào Blacklist: {}", e.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public AuthSecurityInfoResponse getSecurityInfo(String userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));
        boolean hasPassword = user.getPasswordHash() != null && !user.getPasswordHash().isBlank();
        String provider = user.getAuthProvider() != null ? user.getAuthProvider() : "LOCAL";
        return new AuthSecurityInfoResponse(provider, hasPassword, user.getEmail());
    }

    @Transactional
    public void changePassword(String userId, ChangePasswordRequest request) {
        changePassword(userId, null, request);
    }

    @Transactional
    public void changePassword(String userId, String authHeader, ChangePasswordRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        if (user.getPasswordHash() == null || user.getPasswordHash().isBlank()) {
            throw new BusinessException(ErrorCode.OAUTH_ACCOUNT_CANNOT_CHANGE_PASSWORD);
        }

        if (!passwordEncoder.matches(request.oldPassword(), user.getPasswordHash())) {
            throw new BusinessException(ErrorCode.INVALID_CREDENTIALS);
        }

        if (request.oldPassword().equals(request.newPassword())
                || passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BusinessException(ErrorCode.NEW_PASSWORD_SAME_AS_OLD);
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);

        // 1. Thu hồi toàn bộ Refresh Token của user để vô hiệu hóa mọi phiên đăng nhập cũ
        refreshTokenRepository.revokeAllByUserId(userId, Instant.now());

        // 2. Đưa Access Token hiện tại vào Blacklist Redis (chống replay/sử dụng tiếp tục)
        blacklistAccessToken(authHeader);

        log.info("Người dùng id={} đã đổi mật khẩu thành công và thu hồi tất cả phiên đăng nhập", userId);
    }

    public void forgotPassword(ForgotPasswordRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        log.info("Xử lý yêu cầu quên mật khẩu cho email: {}", email);

        // 1. Kiểm tra giới hạn tần suất gửi OTP (Cooldown 60 giây)
        String cooldownKey = RedisCacheConstants.PASSWORD_RESET_COOLDOWN_PREFIX + email;
        if (Boolean.TRUE.equals(stringRedisTemplate.hasKey(cooldownKey))) {
            throw new BusinessException(ErrorCode.OTP_COOLDOWN);
        }

        // Đặt cooldown 60 giây ngay lập tức để chống spam và chống User Enumeration qua Side-Channel Timing/Rate-Limit
        stringRedisTemplate.opsForValue().set(cooldownKey, "1", OTP_COOLDOWN);

        // 2. Kiểm tra sự tồn tại của người dùng
        var userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty()) {
            // Chống User Enumeration: Trả về thành công nhưng không tạo/gửi OTP
            log.warn("Yêu cầu quên mật khẩu cho email không tồn tại trong hệ thống: {}", email);
            return;
        }

        User user = userOpt.get();
        if (!user.getIsActive()) {
            throw new BusinessException(ErrorCode.ACCOUNT_LOCKED);
        }

        // 3. Tạo mã OTP ngẫu nhiên 6 chữ số bằng CSPRNG (Cryptographically Secure)
        String otp = generateSecureOtp();

        // 4. Lưu OTP vào Redis với thời hạn 15 phút
        String otpKey = RedisCacheConstants.PASSWORD_RESET_OTP_PREFIX + email;
        stringRedisTemplate.opsForValue().set(otpKey, otp, OTP_EXPIRATION);

        // 5. Reset số lần nhập sai khi mã OTP mới được tạo
        stringRedisTemplate.delete(RedisCacheConstants.PASSWORD_RESET_ATTEMPTS_PREFIX + email);

        // 6. Gửi mã OTP qua EmailService (tuân thủ Dependency Inversion Principle)
        emailService.sendPasswordResetOtp(email, otp, OTP_EXPIRATION_MINUTES);
    }

    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String inputOtp = request.otp().trim();
        log.info("Xử lý đặt lại mật khẩu bằng mã OTP cho email: {}", email);

        String otpKey = RedisCacheConstants.PASSWORD_RESET_OTP_PREFIX + email;
        String attemptsKey = RedisCacheConstants.PASSWORD_RESET_ATTEMPTS_PREFIX + email;

        // 1. Kiểm tra mã OTP trong Redis trước (tránh tạo attemptsKey rác nếu OTP không tồn tại/đã hết hạn)
        String storedOtp = stringRedisTemplate.opsForValue().get(otpKey);
        if (storedOtp == null) {
            log.warn("Mã OTP khôi phục mật khẩu không tồn tại hoặc đã hết hạn cho email: {}", email);
            throw new BusinessException(ErrorCode.INVALID_OTP);
        }

        // 2. Tăng số lần thử một cách nguyên tử (Atomic Increment) để chống Race Condition Brute-Force
        Long currentAttempts = stringRedisTemplate.opsForValue().increment(attemptsKey);
        if (currentAttempts != null && currentAttempts == 1) {
            stringRedisTemplate.expire(attemptsKey, OTP_ATTEMPTS_TTL);
        }

        if (currentAttempts != null && currentAttempts > maxOtpAttempts) {
            stringRedisTemplate.delete(otpKey);
            log.warn("Email {} đã vượt quá số lần thử OTP tối đa ({}). Mã OTP bị khóa.", email, maxOtpAttempts);
            throw new BusinessException(ErrorCode.OTP_ATTEMPTS_EXCEEDED);
        }

        // 3. So sánh mã OTP
        if (!storedOtp.equals(inputOtp)) {
            if (currentAttempts != null && currentAttempts >= maxOtpAttempts) {
                stringRedisTemplate.delete(otpKey);
                log.warn("Email {} đã nhập sai OTP lần thứ {}. Mã OTP đã bị hủy để chống brute-force.", email, currentAttempts);
                throw new BusinessException(ErrorCode.OTP_ATTEMPTS_EXCEEDED);
            }
            log.warn("Mã OTP khôi phục mật khẩu không chính xác cho email: {} (Lần thử: {}/{})",
                    email, currentAttempts, maxOtpAttempts);
            throw new BusinessException(ErrorCode.INVALID_OTP);
        }

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        if (!user.getIsActive()) {
            throw new BusinessException(ErrorCode.ACCOUNT_LOCKED);
        }

        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BusinessException(ErrorCode.NEW_PASSWORD_SAME_AS_OLD);
        }

        // 3. Cập nhật mật khẩu mới
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);

        // 4. Vô hiệu hóa mã OTP và dọn dẹp các khóa liên quan
        stringRedisTemplate.delete(otpKey);
        stringRedisTemplate.delete(RedisCacheConstants.PASSWORD_RESET_COOLDOWN_PREFIX + email);
        stringRedisTemplate.delete(attemptsKey);

        // 5. Thu hồi toàn bộ phiên đăng nhập cũ (Refresh Tokens) của người dùng để bảo mật
        refreshTokenRepository.revokeAllByUserId(user.getId(), Instant.now());

        log.info("Người dùng id={} (email={}) đã đặt lại mật khẩu thành công qua OTP và thu hồi mọi phiên đăng nhập cũ",
                user.getId(), email);
    }

    @Transactional
    public void verifyEmail(VerifyEmailRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String inputOtp = request.otp().trim();
        log.info("Xử lý kích hoạt tài khoản bằng mã OTP cho email: {}", email);

        String otpKey = RedisCacheConstants.ACCOUNT_VERIFY_OTP_PREFIX + email;
        String attemptsKey = RedisCacheConstants.ACCOUNT_VERIFY_ATTEMPTS_PREFIX + email;

        // 1. Kiểm tra mã OTP trong Redis trước (tránh tạo attemptsKey rác nếu OTP không tồn tại/đã hết hạn)
        String storedOtp = stringRedisTemplate.opsForValue().get(otpKey);
        if (storedOtp == null) {
            log.warn("Mã OTP kích hoạt tài khoản không tồn tại hoặc đã hết hạn cho email: {}", email);
            throw new BusinessException(ErrorCode.INVALID_VERIFY_OTP);
        }

        // 2. Tăng số lần thử một cách nguyên tử (Atomic Increment) để chống Race Condition Brute-Force
        Long currentAttempts = stringRedisTemplate.opsForValue().increment(attemptsKey);
        if (currentAttempts != null && currentAttempts == 1) {
            stringRedisTemplate.expire(attemptsKey, OTP_ATTEMPTS_TTL);
        }

        if (currentAttempts != null && currentAttempts > maxOtpAttempts) {
            stringRedisTemplate.delete(otpKey);
            log.warn("Email {} đã vượt quá số lần thử OTP kích hoạt tối đa ({}). Mã OTP bị hủy.", email, maxOtpAttempts);
            throw new BusinessException(ErrorCode.OTP_ATTEMPTS_EXCEEDED);
        }

        // 3. So sánh mã OTP
        if (!storedOtp.equals(inputOtp)) {
            if (currentAttempts != null && currentAttempts >= maxOtpAttempts) {
                stringRedisTemplate.delete(otpKey);
                log.warn("Email {} đã nhập sai OTP kích hoạt lần thứ {}. Mã OTP đã bị hủy để chống brute-force.", email, currentAttempts);
                throw new BusinessException(ErrorCode.OTP_ATTEMPTS_EXCEEDED);
            }
            log.warn("Mã OTP kích hoạt tài khoản không chính xác cho email: {} (Lần thử: {}/{})",
                    email, currentAttempts, maxOtpAttempts);
            throw new BusinessException(ErrorCode.INVALID_VERIFY_OTP);
        }

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        if (Boolean.TRUE.equals(user.getIsActive())) {
            throw new BusinessException(ErrorCode.ACCOUNT_ALREADY_VERIFIED);
        }

        // 3. Kích hoạt tài khoản người dùng
        user.setIsActive(true);

        // 4. Lấy fullName từ trường lưu trữ đăng ký bền vững (fallback về username nếu trống)
        String fullName = (user.getRegistrationFullName() != null && !user.getRegistrationFullName().isBlank())
                ? user.getRegistrationFullName()
                : user.getUsername();

        // Giải phóng trường lưu trữ đăng ký tạm thời sau khi đã onboard thành công
        user.setRegistrationFullName(null);
        userRepository.save(user);

        // 5. Chính thức chào đón thành viên mới vào Mạng xã hội (Lưu Outbox và bắn sang Kafka)
        var event = new UserRegisteredEvent(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                fullName,
                user.getRole()
        );
        OutboxEvent outbox = outboxHelper.buildEvent(
                new OutboxEvent(),
                AggregateTypeConstants.USER,
                user.getId(),
                OutboxEventType.USER_REGISTERED,
                event
        );
        outboxEventRepository.save(outbox);
        eventPublisher.publishEvent(new OutboxTriggerEvent(AggregateTypeConstants.USER, user.getId()));

        // 6. Vô hiệu hóa mã OTP và dọn dẹp các khóa liên quan trong Redis
        stringRedisTemplate.delete(otpKey);
        stringRedisTemplate.delete(RedisCacheConstants.ACCOUNT_VERIFY_COOLDOWN_PREFIX + email);
        stringRedisTemplate.delete(attemptsKey);

        log.info("Người dùng id={} (email={}) đã kích hoạt tài khoản thành công qua OTP", user.getId(), email);
    }

    public void resendVerification(ResendVerificationRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        log.info("Xử lý yêu cầu gửi lại OTP kích hoạt tài khoản cho email: {}", email);

        // 1. Kiểm tra giới hạn tần suất gửi OTP (Cooldown 60 giây)
        String cooldownKey = RedisCacheConstants.ACCOUNT_VERIFY_COOLDOWN_PREFIX + email;
        if (Boolean.TRUE.equals(stringRedisTemplate.hasKey(cooldownKey))) {
            throw new BusinessException(ErrorCode.OTP_COOLDOWN);
        }

        // 2. Kiểm tra sự tồn tại của người dùng
        var userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty()) {
            // Chống User Enumeration: Trả về thành công nhưng không tạo/gửi OTP
            log.warn("Yêu cầu gửi lại OTP kích hoạt cho email không tồn tại trong hệ thống: {}", email);
            return;
        }

        User user = userOpt.get();
        if (Boolean.TRUE.equals(user.getIsActive())) {
            throw new BusinessException(ErrorCode.ACCOUNT_ALREADY_VERIFIED);
        }

        // 3. Tạo và gửi mã OTP kích hoạt mới
        generateAndSendVerificationOtp(email);
    }

    public void generateAndSendVerificationOtp(String email) {
        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);

        // 1. Tạo mã OTP ngẫu nhiên 6 chữ số bằng CSPRNG (Cryptographically Secure)
        String otp = generateSecureOtp();

        // 2. Lưu OTP vào Redis với thời hạn 15 phút
        String otpKey = RedisCacheConstants.ACCOUNT_VERIFY_OTP_PREFIX + normalizedEmail;
        stringRedisTemplate.opsForValue().set(otpKey, otp, OTP_EXPIRATION);

        // 3. Đặt cooldown 60 giây để chống spam gửi OTP liên tục
        String cooldownKey = RedisCacheConstants.ACCOUNT_VERIFY_COOLDOWN_PREFIX + normalizedEmail;
        stringRedisTemplate.opsForValue().set(cooldownKey, "1", OTP_COOLDOWN);

        // 4. Reset số lần nhập sai khi mã OTP mới được tạo
        stringRedisTemplate.delete(RedisCacheConstants.ACCOUNT_VERIFY_ATTEMPTS_PREFIX + normalizedEmail);

        // 5. Gửi mã OTP qua EmailService (tuân thủ Dependency Inversion Principle)
        emailService.sendAccountVerificationOtp(normalizedEmail, otp, OTP_EXPIRATION_MINUTES);
    }

    @Transactional
    public void updateUserStatusInternal(String userId, boolean active) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));
        if (!active && "ROLE_ADMIN".equals(user.getRole())) {
            log.warn("Từ chối khóa tài khoản quản trị viên: userId={}", userId);
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        user.setIsActive(active);
        userRepository.save(user);
        if (!active) {
            refreshTokenRepository.revokeAllByUserId(userId, Instant.now());
            stringRedisTemplate.opsForValue().set(RedisCacheConstants.LOCKED_USER_PREFIX + userId, "true");
        } else {
            stringRedisTemplate.delete(RedisCacheConstants.LOCKED_USER_PREFIX + userId);
        }
        log.info("Cập nhật trạng thái người dùng nội bộ: userId={}, active={}", userId, active);
    }

    private String generateSecureOtp() {
        return String.format(OTP_FORMAT, SECURE_RANDOM.nextInt(OTP_BOUND));
    }

    @Scheduled(cron = ScheduleConstants.CRON_DAILY_3AM)
    @Transactional
    public void cleanupExpiredTokens() {
        int deletedCount = refreshTokenRepository.deleteExpiredOrRevokedTokens(Instant.now());
        if (deletedCount > 0) {
            log.info("Dọn dẹp định kỳ: Đã xóa {} refresh token hết hạn hoặc đã thu hồi", deletedCount);
        }
    }

    @Scheduled(cron = ScheduleConstants.CRON_DAILY_3AM)
    @Transactional
    public void cleanupUnverifiedAccounts() {
        Instant threshold = Instant.now().minus(UNVERIFIED_ACCOUNT_EXPIRATION);
        int deletedCount = userRepository.deleteUnverifiedAccountsCreatedBefore(threshold);
        if (deletedCount > 0) {
            log.info("Dọn dẹp định kỳ: Đã xóa {} tài khoản chưa kích hoạt quá {} giờ",
                    deletedCount, UNVERIFIED_ACCOUNT_EXPIRATION.toHours());
        }
    }

    private String createAndSaveRefreshToken(String userId) {
        String token = UUID.randomUUID().toString().replace("-", "")
                + UUID.randomUUID().toString().replace("-", "");
        Instant expiresAt = Instant.now().plusMillis(jwtService.getRefreshTokenExpiration());

        RefreshToken refreshToken = RefreshToken.builder()
                .userId(userId)
                .token(token)
                .expiresAt(expiresAt)
                .revoked(false)
                .build();

        refreshTokenRepository.save(refreshToken);
        return token;
    }
}
