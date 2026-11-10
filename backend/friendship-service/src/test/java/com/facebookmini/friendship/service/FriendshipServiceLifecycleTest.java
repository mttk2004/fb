package com.facebookmini.friendship.service;

import com.facebookmini.common.constant.FriendshipRelationConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.friendship.entity.Friendship;
import com.facebookmini.friendship.entity.FriendshipOutboxEvent;
import com.facebookmini.friendship.entity.FriendshipStatus;
import com.facebookmini.friendship.repository.FriendshipOutboxEventRepository;
import com.facebookmini.friendship.repository.FriendshipRepository;
import com.facebookmini.friendship.repository.UserProfileCacheRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FriendshipServiceLifecycleTest {

    @Mock
    private FriendshipRepository friendshipRepository;
    @Mock
    private UserProfileCacheRepository userProfileCacheRepository;
    @Mock
    private FriendshipOutboxEventRepository outboxEventRepository;
    @Mock
    private OutboxEventPublisherHelper outboxHelper;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private FriendshipService friendshipService;

    @BeforeEach
    void setUp() {
        friendshipService = new FriendshipService(
                friendshipRepository,
                userProfileCacheRepository,
                outboxEventRepository,
                outboxHelper,
                eventPublisher
        );
        ReflectionTestUtils.setField(friendshipService, "maxFriendsLimit", 5000L);
    }

    @Test
    @DisplayName("acceptFriendRequest() should update status to ACCEPTED and produce outbox events")
    void testAcceptFriendRequest_success() {
        String receiverId = "user-receiver";
        String requesterId = "user-requester";

        Friendship friendship = Friendship.createInitial(requesterId, receiverId);
        friendship.setId("fs-100");
        friendship.setStatus(FriendshipStatus.PENDING);

        when(friendshipRepository.countFriends(receiverId)).thenReturn(10L);
        when(friendshipRepository.countFriends(requesterId)).thenReturn(20L);
        when(friendshipRepository.findFriendshipBetween(receiverId, requesterId)).thenReturn(Optional.of(friendship));
        when(outboxHelper.buildEvent(any(), any(), any(), any(OutboxEventType.class), any())).thenReturn(new FriendshipOutboxEvent());

        friendshipService.acceptFriendRequest(receiverId, requesterId);

        assertEquals(FriendshipStatus.ACCEPTED, friendship.getStatus());
        verify(friendshipRepository).save(friendship);
        verify(outboxEventRepository, times(2)).save(any(FriendshipOutboxEvent.class));
        verify(eventPublisher, times(2)).publishEvent(any(Object.class));
    }

    @Test
    @DisplayName("acceptFriendRequest() should throw UNAUTHORIZED_ACTION when requester tries to accept own request")
    void testAcceptFriendRequest_unauthorizedAction() {
        String requesterId = "user-requester";
        String receiverId = "user-receiver";

        Friendship friendship = Friendship.createInitial(requesterId, receiverId);
        friendship.setStatus(FriendshipStatus.PENDING);

        when(friendshipRepository.countFriends(requesterId)).thenReturn(10L);
        when(friendshipRepository.countFriends(receiverId)).thenReturn(20L);
        when(friendshipRepository.findFriendshipBetween(requesterId, receiverId)).thenReturn(Optional.of(friendship));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> friendshipService.acceptFriendRequest(requesterId, receiverId));

        assertEquals(ErrorCode.FORBIDDEN, ex.getErrorCode());
        verify(friendshipRepository, never()).save(any());
    }

    @Test
    @DisplayName("acceptFriendRequest() should throw FRIEND_LIMIT_EXCEEDED when friend limit is reached")
    void testAcceptFriendRequest_friendLimitExceeded() {
        when(friendshipRepository.countFriends("user-1")).thenReturn(5000L);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> friendshipService.acceptFriendRequest("user-1", "user-2"));

        assertEquals(ErrorCode.FRIEND_LIMIT_EXCEEDED, ex.getErrorCode());
        verify(friendshipRepository, never()).findFriendshipBetween(anyString(), anyString());
    }

    @Test
    @DisplayName("rejectFriendRequest() should update status to REJECTED")
    void testRejectFriendRequest_success() {
        String receiverId = "user-receiver";
        String requesterId = "user-requester";

        Friendship friendship = Friendship.createInitial(requesterId, receiverId);
        friendship.setStatus(FriendshipStatus.PENDING);

        when(friendshipRepository.findFriendshipBetween(receiverId, requesterId)).thenReturn(Optional.of(friendship));

        friendshipService.rejectFriendRequest(receiverId, requesterId);

        assertEquals(FriendshipStatus.REJECTED, friendship.getStatus());
        verify(friendshipRepository).save(friendship);
    }

    @Test
    @DisplayName("rejectFriendRequest() should throw FRIEND_REQUEST_NOT_FOUND when friendship does not exist")
    void testRejectFriendRequest_notFound() {
        when(friendshipRepository.findFriendshipBetween("u1", "u2")).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class,
                () -> friendshipService.rejectFriendRequest("u1", "u2"));

        assertEquals(ErrorCode.FRIEND_REQUEST_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("getFriendshipStatus() should return BLOCKED_MUTUAL when status is BLOCKED_MUTUAL")
    void testGetFriendshipStatus_blockedMutual() {
        Friendship friendship = Friendship.createInitial("u1", "u2");
        friendship.setStatus(FriendshipStatus.BLOCKED_MUTUAL);

        when(friendshipRepository.findFriendshipBetween("u1", "u2")).thenReturn(Optional.of(friendship));

        var res = friendshipService.getFriendshipStatus("u1", "u2");

        assertEquals(FriendshipRelationConstants.BLOCKED_MUTUAL, res.status());
    }

    @Test
    @DisplayName("getFriendshipStatus() should return BLOCKED_BY_ME when current user is requester and status is BLOCKED")
    void testGetFriendshipStatus_blockedByMe() {
        Friendship friendship = Friendship.createInitial("u1", "u2");
        friendship.setStatus(FriendshipStatus.BLOCKED);

        when(friendshipRepository.findFriendshipBetween("u1", "u2")).thenReturn(Optional.of(friendship));

        var res = friendshipService.getFriendshipStatus("u1", "u2");

        assertEquals(FriendshipRelationConstants.BLOCKED_BY_ME, res.status());
    }

    @Test
    @DisplayName("getFriendshipStatus() should return BLOCKED_BY_TARGET when target is requester and status is BLOCKED")
    void testGetFriendshipStatus_blockedByTarget() {
        Friendship friendship = Friendship.createInitial("u2", "u1");
        friendship.setStatus(FriendshipStatus.BLOCKED);

        when(friendshipRepository.findFriendshipBetween("u1", "u2")).thenReturn(Optional.of(friendship));

        var res = friendshipService.getFriendshipStatus("u1", "u2");

        assertEquals(FriendshipRelationConstants.BLOCKED_BY_TARGET, res.status());
    }
}
