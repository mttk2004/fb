package com.orbi.friendship.service;

import com.orbi.common.constant.AggregateTypeConstants;
import com.orbi.common.constant.CommonConstants;
import com.orbi.common.constant.FriendshipRelationConstants;
import com.orbi.common.constant.NotificationMessageConstants;
import com.orbi.common.dto.PagedResponse;
import com.orbi.common.event.FriendshipAction;
import com.orbi.common.event.FriendshipChangedEvent;
import com.orbi.common.event.NotificationEvent;
import com.orbi.common.event.NotificationType;
import com.orbi.common.exception.BusinessException;
import com.orbi.common.exception.ErrorCode;
import com.orbi.common.outbox.OutboxEventPublisherHelper;
import com.orbi.common.outbox.OutboxEventType;
import com.orbi.common.outbox.OutboxTriggerEvent;
import com.orbi.common.util.Pageables;
import com.orbi.friendship.dto.FriendProfileResponse;
import com.orbi.friendship.dto.FriendSuggestionResponse;
import com.orbi.friendship.dto.FriendshipResponse;
import com.orbi.friendship.dto.FriendshipStatusResponse;
import com.orbi.friendship.entity.Friendship;
import com.orbi.friendship.entity.FriendshipOutboxEvent;
import com.orbi.friendship.entity.FriendshipStatus;
import com.orbi.friendship.entity.UserProfileCache;
import com.orbi.friendship.repository.FriendshipOutboxEventRepository;
import com.orbi.friendship.repository.FriendshipRepository;
import com.orbi.friendship.repository.UserProfileCacheRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class FriendshipService {

    private final FriendshipRepository friendshipRepository;
    private final UserProfileCacheRepository userProfileCacheRepository;
    private final FriendshipOutboxEventRepository outboxEventRepository;
    private final OutboxEventPublisherHelper outboxHelper;
    private final ApplicationEventPublisher eventPublisher;

    @Value("${application.business.max-friends:5000}")
    private long maxFriendsLimit;

    private void saveOutboxEvent(String aggregateId, OutboxEventType eventType, Object payload) {
        FriendshipOutboxEvent event = outboxHelper.buildEvent(
                new FriendshipOutboxEvent(),
                AggregateTypeConstants.FRIENDSHIP,
                aggregateId,
                eventType,
                payload
        );
        outboxEventRepository.save(event);
        eventPublisher.publishEvent(new OutboxTriggerEvent(AggregateTypeConstants.FRIENDSHIP, aggregateId));
    }

    private NotificationEvent buildFriendshipNotification(
            String recipientId,
            String actorId,
            NotificationType type,
            String targetId,
            String actionSuffix
    ) {
        UserProfileCache actor = userProfileCacheRepository.findById(actorId).orElse(null);
        String actorName = CommonConstants.resolveDisplayName(actor != null ? actor.getDisplayName() : null);
        String actorAvatarUrl = (actor != null) ? actor.getAvatarUrl() : null;
        return new NotificationEvent(
                recipientId,
                actorId,
                actorName,
                actorAvatarUrl,
                type,
                targetId,
                actorName + " " + actionSuffix
        );
    }

    @Transactional
    public FriendshipResponse sendFriendRequest(String requesterId, String receiverId) {
        if (Objects.equals(requesterId, receiverId)) {
            throw new BusinessException(ErrorCode.SELF_FRIEND_REQUEST);
        }

        if (friendshipRepository.countFriends(requesterId) >= maxFriendsLimit ||
            friendshipRepository.countFriends(receiverId) >= maxFriendsLimit) {
            throw new BusinessException(ErrorCode.FRIEND_LIMIT_EXCEEDED);
        }

        var friendship = friendshipRepository
                .findFriendshipBetween(requesterId, receiverId)
                .map(existing -> {
                    existing.processSendRequest(requesterId, receiverId);
                    return existing;
                })
                .orElseGet(() -> Friendship.createInitial(requesterId, receiverId));

        var savedFriendship = friendshipRepository.save(friendship);

        if (savedFriendship.getStatus() == FriendshipStatus.ACCEPTED) {
            var event = new FriendshipChangedEvent(requesterId, receiverId, FriendshipAction.FRIENDED);
            saveOutboxEvent(requesterId, OutboxEventType.FRIENDSHIP_CHANGED, event);

            var notification = buildFriendshipNotification(
                    receiverId,
                    requesterId,
                    NotificationType.FRIEND_ACCEPTED,
                    String.valueOf(savedFriendship.getId()),
                    NotificationMessageConstants.SUFFIX_FRIEND_ACCEPTED
            );
            saveOutboxEvent(receiverId, OutboxEventType.NOTIFICATION, notification);
        } else {
            // Lưu sự kiện thông báo vào Outbox trong cùng DB Transaction
            var notification = buildFriendshipNotification(
                    receiverId,
                    requesterId,
                    NotificationType.FRIEND_REQUEST,
                    String.valueOf(savedFriendship.getId()),
                    NotificationMessageConstants.SUFFIX_FRIEND_REQUEST
            );
            saveOutboxEvent(receiverId, OutboxEventType.NOTIFICATION, notification);
        }

        return FriendshipResponse.from(savedFriendship);
    }

    @Transactional
    public void acceptFriendRequest(String currentUserId, String requesterId) {
        if (friendshipRepository.countFriends(currentUserId) >= maxFriendsLimit ||
            friendshipRepository.countFriends(requesterId) >= maxFriendsLimit) {
            throw new BusinessException(ErrorCode.FRIEND_LIMIT_EXCEEDED);
        }

        var friendship = friendshipRepository
                .findFriendshipBetween(currentUserId, requesterId)
                .orElseThrow(() -> new BusinessException(ErrorCode.FRIEND_REQUEST_NOT_FOUND));

        friendship.getStatus().handleAccept(friendship, currentUserId);
        friendshipRepository.save(friendship);

        var event = new FriendshipChangedEvent(currentUserId, requesterId, FriendshipAction.FRIENDED);
        saveOutboxEvent(currentUserId, OutboxEventType.FRIENDSHIP_CHANGED, event);

        // Lưu sự kiện thông báo vào Outbox trong cùng DB Transaction
        var notification = buildFriendshipNotification(
                requesterId,
                currentUserId,
                NotificationType.FRIEND_ACCEPTED,
                String.valueOf(friendship.getId()),
                NotificationMessageConstants.SUFFIX_FRIEND_ACCEPTED
        );
        saveOutboxEvent(requesterId, OutboxEventType.NOTIFICATION, notification);
    }

    @Transactional
    public void rejectFriendRequest(String currentUserId, String requesterId) {
        var friendship = friendshipRepository
                .findFriendshipBetween(currentUserId, requesterId)
                .orElseThrow(() -> new BusinessException(ErrorCode.FRIEND_REQUEST_NOT_FOUND));

        friendship.getStatus().handleReject(friendship, currentUserId);
        friendshipRepository.save(friendship);
    }

    @Transactional
    public void cancelFriendRequest(String currentUserId, String receiverId) {
        var friendship = friendshipRepository
                .findFriendshipBetween(currentUserId, receiverId)
                .orElseThrow(() -> new BusinessException(ErrorCode.FRIEND_REQUEST_NOT_FOUND));

        friendship.getStatus().handleCancel(friendship, currentUserId);
        friendship.markAsDeleted(currentUserId);
        friendshipRepository.save(friendship);
    }

    @Transactional
    public void unfriend(String currentUserId, String friendId) {
        var friendship = friendshipRepository
                .findFriendshipBetween(currentUserId, friendId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FRIENDS));

        friendship.getStatus().handleUnfriend(friendship, currentUserId);
        friendship.markAsDeleted(currentUserId);
        friendshipRepository.save(friendship);

        var event = new FriendshipChangedEvent(currentUserId, friendId, FriendshipAction.UNFRIENDED);
        saveOutboxEvent(currentUserId, OutboxEventType.FRIENDSHIP_CHANGED, event);
    }

    @Transactional
    public void block(String currentUserId, String blockedId) {
        if (Objects.equals(currentUserId, blockedId)) {
            throw new BusinessException(ErrorCode.CANNOT_BLOCK_SELF);
        }

        var friendship = friendshipRepository
                .findFriendshipBetween(currentUserId, blockedId)
                .orElseGet(() -> Friendship.createInitial(currentUserId, blockedId));

        friendship.block(currentUserId, blockedId);
        friendshipRepository.save(friendship);

        var event = new FriendshipChangedEvent(currentUserId, blockedId, FriendshipAction.BLOCKED);
        saveOutboxEvent(currentUserId, OutboxEventType.FRIENDSHIP_CHANGED, event);
    }

    @Transactional
    public void unblock(String currentUserId, String blockedId) {
        if (Objects.equals(currentUserId, blockedId)) {
            throw new BusinessException(ErrorCode.USER_NOT_BLOCKED);
        }

        var friendship = friendshipRepository
                .findFriendshipBetween(currentUserId, blockedId)
                .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_BLOCKED));

        boolean wasMutual = friendship.getStatus() == FriendshipStatus.BLOCKED_MUTUAL;
        friendship.getStatus().handleUnblock(friendship, currentUserId);

        if (wasMutual) {
            // Vẫn còn 1 người đang chặn -> Lưu lại trạng thái BLOCKED đơn phương, không xóa quan hệ
            friendshipRepository.save(friendship);
        } else {
            // Người chặn duy nhất gỡ chặn -> Đánh dấu xóa quan hệ
            friendship.markAsDeleted(currentUserId);
            friendshipRepository.save(friendship);
        }

        var event = new FriendshipChangedEvent(currentUserId, blockedId, FriendshipAction.UNBLOCKED);
        saveOutboxEvent(currentUserId, OutboxEventType.FRIENDSHIP_CHANGED, event);
    }

    @Transactional(readOnly = true)
    public PagedResponse<FriendProfileResponse> getFriends(String currentUserId, String q, int page, int size) {
        String cleanQuery = (q != null && !q.isBlank()) ? q.trim() : null;
        return PagedResponse.from(friendshipRepository.getFriendProfiles(currentUserId, cleanQuery, Pageables.of(page, size)));
    }

    @Transactional(readOnly = true)
    public PagedResponse<FriendProfileResponse> getFriends(String currentUserId, int page, int size) {
        return getFriends(currentUserId, null, page, size);
    }

    @Transactional(readOnly = true)
    public PagedResponse<FriendProfileResponse> getFriendsOfUser(String currentUserId, String targetUserId, String q, int page, int size) {
        if (currentUserId != null && !currentUserId.isBlank()) {
            if (Objects.equals(currentUserId, targetUserId)) {
                return getFriends(currentUserId, q, page, size);
            }

            friendshipRepository.findFriendshipBetween(currentUserId, targetUserId)
                    .ifPresent(fs -> {
                        if (fs.getStatus().isBlocked()) {
                            throw new BusinessException(ErrorCode.USER_IS_BLOCKED);
                        }
                    });
        }

        String cleanQuery = (q != null && !q.isBlank()) ? q.trim() : null;
        return PagedResponse.from(friendshipRepository.getFriendProfiles(targetUserId, cleanQuery, Pageables.of(page, size)));
    }

    @Transactional(readOnly = true)
    public PagedResponse<FriendProfileResponse> getFriendsOfUser(String currentUserId, String targetUserId, int page, int size) {
        return getFriendsOfUser(currentUserId, targetUserId, null, page, size);
    }

    @Transactional(readOnly = true)
    public long countFriends(String userId) {
        return friendshipRepository.countFriends(userId);
    }

    @Transactional(readOnly = true)
    public long countFriendsOfUser(String currentUserId, String targetUserId) {
        if (currentUserId != null && !currentUserId.isBlank()) {
            if (Objects.equals(currentUserId, targetUserId)) {
                return countFriends(currentUserId);
            }

            friendshipRepository.findFriendshipBetween(currentUserId, targetUserId)
                    .ifPresent(fs -> {
                        if (fs.getStatus().isBlocked()) {
                            throw new BusinessException(ErrorCode.USER_IS_BLOCKED);
                        }
                    });
        }

        return friendshipRepository.countFriends(targetUserId);
    }

    @Transactional(readOnly = true)
    public PagedResponse<FriendProfileResponse> getMutualFriends(String currentUserId, String targetUserId, int page, int size) {
        if (Objects.equals(currentUserId, targetUserId)) {
            return new PagedResponse<>(List.of(), page, size, 0, 0, true);
        }

        friendshipRepository.findFriendshipBetween(currentUserId, targetUserId)
                .ifPresent(fs -> {
                    if (fs.getStatus().isBlocked()) {
                        throw new BusinessException(ErrorCode.USER_IS_BLOCKED);
                    }
                });

        return PagedResponse.from(friendshipRepository.getMutualFriendProfiles(
                currentUserId,
                targetUserId,
                Pageables.of(page, size)
        ));
    }

    @Transactional(readOnly = true)
    public long countMutualFriends(String currentUserId, String targetUserId) {
        if (Objects.equals(currentUserId, targetUserId)) {
            return 0L;
        }

        friendshipRepository.findFriendshipBetween(currentUserId, targetUserId)
                .ifPresent(fs -> {
                    if (fs.getStatus().isBlocked()) {
                        throw new BusinessException(ErrorCode.USER_IS_BLOCKED);
                    }
                });

        return friendshipRepository.countMutualFriends(currentUserId, targetUserId);
    }

    @Transactional(readOnly = true)
    public PagedResponse<FriendProfileResponse> getProfilesWithPendingRequest(String currentUserId, int page, int size) {
        return PagedResponse.from(friendshipRepository.getProfilesWithPendingRequest(currentUserId, Pageables.of(page, size)));
    }

    @Transactional(readOnly = true)
    public long countPendingFriendRequests(String currentUserId) {
        if (currentUserId == null || currentUserId.isBlank()) {
            return 0L;
        }
        return friendshipRepository.countPendingFriendRequests(currentUserId);
    }

    @Transactional(readOnly = true)
    public PagedResponse<FriendProfileResponse> getSentFriendRequests(String currentUserId, int page, int size) {
        return PagedResponse.from(friendshipRepository.getProfilesWithSentRequest(currentUserId, Pageables.of(page, size)));
    }

    @Transactional(readOnly = true)
    public PagedResponse<FriendProfileResponse> getBlockedUsers(String currentUserId, int page, int size) {
        return PagedResponse.from(friendshipRepository.getBlockedProfiles(currentUserId, Pageables.of(page, size)));
    }

    @Transactional(readOnly = true)
    public Set<String> getBlockedUserIds(String currentUserId) {
        if (currentUserId == null || currentUserId.isBlank()) {
            return Collections.emptySet();
        }
        return new HashSet<>(friendshipRepository.getBlockedUserIds(currentUserId));
    }

    @Transactional(readOnly = true)
    public FriendshipStatusResponse getFriendshipStatus(String currentUserId, String targetUserId) {
        if (Objects.equals(currentUserId, targetUserId)) {
            return new FriendshipStatusResponse(targetUserId, FriendshipRelationConstants.SELF);
        }

        return friendshipRepository.findFriendshipBetween(currentUserId, targetUserId)
                .map(fs -> {
                    String status = switch (fs.getStatus()) {
                        case ACCEPTED -> FriendshipRelationConstants.FRIENDS;
                        case BLOCKED -> fs.getRequesterId().equals(currentUserId)
                                ? FriendshipRelationConstants.BLOCKED_BY_ME
                                : FriendshipRelationConstants.BLOCKED_BY_TARGET;
                        case BLOCKED_MUTUAL -> FriendshipRelationConstants.BLOCKED_MUTUAL;
                        case PENDING -> fs.getRequesterId().equals(currentUserId)
                                ? FriendshipRelationConstants.PENDING_SENT
                                : FriendshipRelationConstants.PENDING_RECEIVED;
                        case REJECTED -> FriendshipRelationConstants.NONE;
                    };
                    return new FriendshipStatusResponse(targetUserId, status);
                })
                .orElseGet(() -> new FriendshipStatusResponse(targetUserId, FriendshipRelationConstants.NONE));
    }

    @Transactional(readOnly = true)
    public PagedResponse<FriendSuggestionResponse> getFriendSuggestions(String currentUserId, int page, int size) {
        var pageable = Pageables.of(page, size);
        var pageResult = friendshipRepository.findFriendSuggestions(currentUserId, pageable);
        return PagedResponse.from(pageResult.map(FriendSuggestionResponse::from));
    }
}
