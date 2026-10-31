package com.facebookmini.friendship.service;

import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.friendship.dto.FriendshipResponse;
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
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FriendshipServiceSendFriendRequestTest {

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
    @DisplayName("sendFriendRequest should throw SELF_FRIEND_REQUEST when requester equals receiver")
    void testSendFriendRequestSelf() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                friendshipService.sendFriendRequest("user-1", "user-1")
        );
        assertEquals(ErrorCode.SELF_FRIEND_REQUEST, ex.getErrorCode());
        verifyNoInteractions(friendshipRepository);
    }

    @Test
    @DisplayName("sendFriendRequest should throw FRIEND_LIMIT_EXCEEDED when requester reaches maxFriendsLimit")
    void testSendFriendRequestRequesterLimitExceeded() {
        when(friendshipRepository.countFriends("user-1")).thenReturn(5000L);

        BusinessException ex = assertThrows(BusinessException.class, () ->
                friendshipService.sendFriendRequest("user-1", "user-2")
        );
        assertEquals(ErrorCode.FRIEND_LIMIT_EXCEEDED, ex.getErrorCode());
        verify(friendshipRepository).countFriends("user-1");
        verify(friendshipRepository, never()).countFriends("user-2");
    }

    @Test
    @DisplayName("sendFriendRequest should throw FRIEND_LIMIT_EXCEEDED when receiver reaches maxFriendsLimit")
    void testSendFriendRequestReceiverLimitExceeded() {
        when(friendshipRepository.countFriends("user-1")).thenReturn(100L);
        when(friendshipRepository.countFriends("user-2")).thenReturn(5000L);

        BusinessException ex = assertThrows(BusinessException.class, () ->
                friendshipService.sendFriendRequest("user-1", "user-2")
        );
        assertEquals(ErrorCode.FRIEND_LIMIT_EXCEEDED, ex.getErrorCode());
        verify(friendshipRepository).countFriends("user-1");
        verify(friendshipRepository).countFriends("user-2");
        verify(friendshipRepository, never()).findFriendshipBetween(any(), any());
    }

    @Test
    @DisplayName("sendFriendRequest should create initial friendship when both users are within limit")
    void testSendFriendRequestSuccess() {
        when(friendshipRepository.countFriends("user-1")).thenReturn(100L);
        when(friendshipRepository.countFriends("user-2")).thenReturn(200L);
        when(friendshipRepository.findFriendshipBetween("user-1", "user-2")).thenReturn(Optional.empty());

        Friendship mockSaved = Friendship.createInitial("user-1", "user-2");
        mockSaved.setId("fs-123");
        when(friendshipRepository.save(any(Friendship.class))).thenReturn(mockSaved);
        when(userProfileCacheRepository.findById("user-1")).thenReturn(Optional.empty());
        when(outboxHelper.buildEvent(any(), any(), any(), any(OutboxEventType.class), any())).thenReturn(new FriendshipOutboxEvent());

        FriendshipResponse response = friendshipService.sendFriendRequest("user-1", "user-2");

        assertNotNull(response);
        assertEquals(FriendshipStatus.PENDING.name(), response.status());
        verify(friendshipRepository).save(any(Friendship.class));
        verify(outboxEventRepository).save(any());
    }
}
