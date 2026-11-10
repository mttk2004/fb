package com.facebookmini.friendship.service;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.friendship.dto.FriendProfileResponse;
import com.facebookmini.friendship.entity.Friendship;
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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FriendshipServiceGetFriendsTest {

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
    @DisplayName("getFriends with query should pass trimmed q to repository")
    void getFriends_withQuery() {
        FriendProfileResponse friend = new FriendProfileResponse("user-2", "nam", "Nam Nguyen", null, false);
        Page<FriendProfileResponse> page = new PageImpl<>(List.of(friend));

        when(friendshipRepository.getFriendProfiles(eq("user-1"), eq("Nam"), any(Pageable.class)))
                .thenReturn(page);

        PagedResponse<FriendProfileResponse> result = friendshipService.getFriends("user-1", "  Nam  ", 0, 10);

        assertThat(result.content()).hasSize(1);
        assertThat(result.content().get(0).username()).isEqualTo("nam");
        verify(friendshipRepository).getFriendProfiles(eq("user-1"), eq("Nam"), any(Pageable.class));
    }

    @Test
    @DisplayName("getFriends with null or blank query should pass null to repository")
    void getFriends_blankQuery() {
        when(friendshipRepository.getFriendProfiles(eq("user-1"), isNull(), any(Pageable.class)))
                .thenReturn(Page.empty());

        PagedResponse<FriendProfileResponse> result = friendshipService.getFriends("user-1", "   ", 0, 10);

        assertThat(result.content()).isEmpty();
        verify(friendshipRepository).getFriendProfiles(eq("user-1"), isNull(), any(Pageable.class));
    }

    @Test
    @DisplayName("getFriendsOfUser should check blocked status and return friends with query")
    void getFriendsOfUser_success() {
        when(friendshipRepository.findFriendshipBetween("user-1", "target-user"))
                .thenReturn(Optional.empty());

        FriendProfileResponse friend = new FriendProfileResponse("user-3", "an", "An Tran", null, false);
        Page<FriendProfileResponse> page = new PageImpl<>(List.of(friend));
        when(friendshipRepository.getFriendProfiles(eq("target-user"), eq("An"), any(Pageable.class)))
                .thenReturn(page);

        PagedResponse<FriendProfileResponse> result = friendshipService.getFriendsOfUser("user-1", "target-user", "An", 0, 10);

        assertThat(result.content()).hasSize(1);
        assertThat(result.content().get(0).displayName()).isEqualTo("An Tran");
    }

    @Test
    @DisplayName("getFriendsOfUser should throw USER_IS_BLOCKED when target is blocked")
    void getFriendsOfUser_blocked() {
        Friendship blocked = Friendship.createInitial("user-1", "target-user");
        blocked.setStatus(FriendshipStatus.BLOCKED);

        when(friendshipRepository.findFriendshipBetween("user-1", "target-user"))
                .thenReturn(Optional.of(blocked));

        assertThatThrownBy(() -> friendshipService.getFriendsOfUser("user-1", "target-user", null, 0, 10))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.USER_IS_BLOCKED));

        verify(friendshipRepository, never()).getFriendProfiles(anyString(), any(), any());
    }
}
