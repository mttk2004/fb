package com.facebookmini.friendship.service;

import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FriendshipServicePendingRequestsCountTest {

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
    }

    @Test
    @DisplayName("countPendingFriendRequests should return count from repository when userId is valid")
    void testCountPendingFriendRequestsValidUser() {
        when(friendshipRepository.countPendingFriendRequests("user-123")).thenReturn(5L);

        long count = friendshipService.countPendingFriendRequests("user-123");

        assertEquals(5L, count);
        verify(friendshipRepository).countPendingFriendRequests("user-123");
    }

    @Test
    @DisplayName("countPendingFriendRequests should return 0 without querying DB when userId is null or blank")
    void testCountPendingFriendRequestsNullOrBlank() {
        assertEquals(0L, friendshipService.countPendingFriendRequests(null));
        assertEquals(0L, friendshipService.countPendingFriendRequests("   "));

        verifyNoInteractions(friendshipRepository);
    }
}
