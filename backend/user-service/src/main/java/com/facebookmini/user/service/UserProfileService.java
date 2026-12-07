package com.facebookmini.user.service;


import com.facebookmini.common.constant.AggregateTypeConstants;
import com.facebookmini.common.constant.CommonConstants;
import com.facebookmini.common.constant.RedisCacheConstants;
import com.facebookmini.common.event.UserProfileUpdatedEvent;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxTriggerEvent;
import com.facebookmini.user.client.FriendshipClient;
import com.facebookmini.user.dto.UpdateAvatarRequest;
import com.facebookmini.user.dto.UpdateCoverRequest;
import com.facebookmini.user.dto.UpdateProfileRequest;
import com.facebookmini.user.dto.UserProfileResponse;
import com.facebookmini.user.entity.UserOutboxEvent;
import com.facebookmini.user.entity.UserProfile;
import com.facebookmini.user.mapper.UserProfileMapper;
import com.facebookmini.user.repository.UserOutboxEventRepository;
import com.facebookmini.user.repository.UserProfileRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class UserProfileService {

    private final UserProfileRepository userProfileRepository;
    private final UserProfileMapper userProfileMapper;
    private final UserOutboxEventRepository outboxEventRepository;
    private final OutboxEventPublisherHelper outboxHelper;
    private final ApplicationEventPublisher eventPublisher;
    private final FriendshipClient friendshipClient;
    private final StringRedisTemplate stringRedisTemplate;

    private void saveOutboxEvent(String aggregateId, OutboxEventType eventType, Object payload) {
        UserOutboxEvent event = outboxHelper.buildEvent(
                new UserOutboxEvent(),
                AggregateTypeConstants.USER,
                aggregateId,
                eventType,
                payload
        );
        outboxEventRepository.save(event);
        eventPublisher.publishEvent(new OutboxTriggerEvent(AggregateTypeConstants.USER, aggregateId));
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getProfile(String targetUserId, String currentUserId) {
        UserProfile profile = userProfileRepository.findByUserId(targetUserId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        if (targetUserId.equals(currentUserId) && Boolean.FALSE.equals(profile.getIsActive())) {
            if (stringRedisTemplate != null) {
                stringRedisTemplate.opsForValue().set(RedisCacheConstants.LOCKED_USER_PREFIX + targetUserId, "true");
            }
            throw new BusinessException(ErrorCode.ACCOUNT_LOCKED);
        }

        return buildProfileResponse(profile, currentUserId);
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getProfile(String userId) {
        return getProfile(userId, null);
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getProfileByUsername(String username, String currentUserId) {
        if (username == null || username.isBlank()) {
            throw new BusinessException(ErrorCode.USER_NOT_FOUND);
        }

        UserProfile profile = userProfileRepository.findByUsername(username.trim().toLowerCase(Locale.ROOT))
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        return buildProfileResponse(profile, currentUserId);
    }

    private UserProfileResponse buildProfileResponse(UserProfile profile, String currentUserId) {
        String targetUserId = profile.getUserId();

        // 1. Xem trang cá nhân của chính mình -> trả về thông tin đầy đủ
        if (currentUserId != null && currentUserId.equals(targetUserId)) {
            return UserProfileResponse.from(profile);
        }

        // 2. Khách vãng lai (chưa đăng nhập) -> ẩn thông tin nhạy cảm (ngày sinh)
        if (currentUserId == null || currentUserId.isBlank()) {
            return UserProfileResponse.from(profile).sanitizeForGuest();
        }

        // 3. Bảo vệ quyền riêng tư: Nếu 1 trong 2 người đã chặn người kia -> từ chối truy cập
        if (friendshipClient.isBlocked(currentUserId, targetUserId)) {
            throw new BusinessException(ErrorCode.TARGET_USER_BLOCKED);
        }

        // 4. Người dùng đã đăng nhập xem hồ sơ người khác hợp lệ -> trả về hồ sơ người dùng
        return UserProfileResponse.from(profile);
    }

    @Transactional
    public UserProfileResponse updateProfile(String userId, UpdateProfileRequest request) {
        if (request == null || request.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST_BODY);
        }

        // 1. Tìm profile hiện tại
        UserProfile profile = userProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        // 2. Cập nhật thông tin
        userProfileMapper.updateProfileFromRequest(request, profile);

        // Cho phép xóa trắng bio (reset về null nếu gửi chuỗi rỗng/khoảng trắng)
        if (request.bio() != null) {
            profile.setBio(request.bio().isBlank() ? null : request.bio().trim());
        }

        // Đồng bộ hóa họ tên nhất quán (DRY Domain Logic)
        profile.syncName(request.fullName(), request.firstName(), request.lastName());

        // 3. Lưu xuống Database
        UserProfile savedProfile = userProfileRepository.save(profile);

        // 4. Lưu sự kiện vào Outbox trong cùng DB Transaction
        String displayName = CommonConstants.resolveDisplayName(savedProfile.getFullName());

        var event = new UserProfileUpdatedEvent(
                userId,
                savedProfile.getUsername(),
                displayName,
                savedProfile.getAvatarUrl(),
                Boolean.TRUE.equals(savedProfile.getIsVerified()));
        saveOutboxEvent(userId, OutboxEventType.USER_PROFILE_UPDATED, event);

        return UserProfileResponse.from(savedProfile);
    }

    @Transactional
    public UserProfileResponse updateAvatar(String userId, UpdateAvatarRequest request) {
        if (request == null || request.avatarUrl() == null || request.avatarUrl().isBlank()) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST_BODY);
        }

        UserProfile profile = userProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        profile.setAvatarUrl(request.avatarUrl().trim());
        UserProfile savedProfile = userProfileRepository.save(profile);

        // Lưu sự kiện vào Outbox trong cùng DB Transaction để đồng bộ sang post-service, search-service, friendship-service
        String displayName = CommonConstants.resolveDisplayName(savedProfile.getFullName());

        var event = new UserProfileUpdatedEvent(
                userId,
                savedProfile.getUsername(),
                displayName,
                savedProfile.getAvatarUrl(),
                Boolean.TRUE.equals(savedProfile.getIsVerified()));
        saveOutboxEvent(userId, OutboxEventType.USER_PROFILE_UPDATED, event);

        return UserProfileResponse.from(savedProfile);
    }

    @Transactional
    public UserProfileResponse updateCover(String userId, UpdateCoverRequest request) {
        if (request == null || request.coverUrl() == null || request.coverUrl().isBlank()) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST_BODY);
        }

        UserProfile profile = userProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));

        profile.setCoverUrl(request.coverUrl().trim());
        UserProfile savedProfile = userProfileRepository.save(profile);

        return UserProfileResponse.from(savedProfile);
    }

    @Transactional(readOnly = true)
    public List<UserProfileResponse> getBatchProfiles(List<String> userIds) {
        return getBatchProfiles(userIds, null);
    }

    @Transactional(readOnly = true)
    public List<UserProfileResponse> getBatchProfiles(List<String> userIds, String currentUserId) {
        if (userIds == null || userIds.isEmpty()) {
            return Collections.emptyList();
        }
        boolean isGuest = currentUserId == null || currentUserId.isBlank();
        return userProfileRepository.findByUserIdIn(userIds).stream()
                .filter(profile -> isGuest
                        || currentUserId.equals(profile.getUserId())
                        || !friendshipClient.isBlocked(currentUserId, profile.getUserId()))
                .map(profile -> isGuest
                        ? UserProfileResponse.from(profile).sanitizeForGuest()
                        : UserProfileResponse.from(profile))
                .toList();
    }
}
