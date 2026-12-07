package com.facebookmini.friendship.service;

import com.facebookmini.common.constant.FriendshipRelationConstants;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.friendship.dto.FriendProfileResponse;
import com.facebookmini.friendship.dto.FriendSuggestionProjection;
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
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FriendshipServiceCoverageTest {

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

    @InjectMocks
    private FriendshipService friendshipService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(friendshipService, "maxFriendsLimit", 5000L);
        lenient().when(outboxHelper.buildEvent(any(), anyString(), anyString(), any(OutboxEventType.class), any()))
                .thenReturn(new FriendshipOutboxEvent());
    }

    @Test
    @DisplayName("rejectFriendRequest, cancelFriendRequest, and unfriend handle valid & missing relations")
    void rejectCancelUnfriend() {
        // Reject
        Friendship pendingForReject = Friendship.createInitial("u-2", "u-1");
        when(friendshipRepository.findFriendshipBetween("u-1", "u-2")).thenReturn(Optional.of(pendingForReject));
        friendshipService.rejectFriendRequest("u-1", "u-2");
        assertThat(pendingForReject.getStatus()).isEqualTo(FriendshipStatus.REJECTED);

        // Cancel
        Friendship pendingForCancel = Friendship.createInitial("u-1", "u-3");
        when(friendshipRepository.findFriendshipBetween("u-1", "u-3")).thenReturn(Optional.of(pendingForCancel));
        friendshipService.cancelFriendRequest("u-1", "u-3");
        assertThat(pendingForCancel.isDeleted()).isTrue();

        // Unfriend
        Friendship accepted = Friendship.createInitial("u-1", "u-4");
        accepted.setStatus(FriendshipStatus.ACCEPTED);
        when(friendshipRepository.findFriendshipBetween("u-1", "u-4")).thenReturn(Optional.of(accepted));
        friendshipService.unfriend("u-1", "u-4");
        assertThat(accepted.isDeleted()).isTrue();
        verify(outboxEventRepository).save(any(FriendshipOutboxEvent.class));

        // Missing relation throws
        when(friendshipRepository.findFriendshipBetween("u-1", "missing")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> friendshipService.unfriend("u-1", "missing"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.NOT_FRIENDS));
    }

    @Test
    @DisplayName("getFriends, getFriendsOfUser, countFriendsOfUser, and mutual friends enforce block guards")
    void queryFriendsAndMutualFriends_withBlockGuards() {
        Page<FriendProfileResponse> emptyPage = Page.empty();
        when(friendshipRepository.getFriendProfiles(eq("u-1"), isNull(), any(Pageable.class))).thenReturn(emptyPage);
        when(friendshipRepository.getFriendProfiles(eq("u-2"), eq("kiet"), any(Pageable.class))).thenReturn(emptyPage);
        when(friendshipRepository.countFriends("u-1")).thenReturn(5L);
        when(friendshipRepository.countFriends("u-2")).thenReturn(3L);

        assertThat(friendshipService.getFriends("u-1", 0, 10).content()).isEmpty();
        assertThat(friendshipService.getFriendsOfUser("u-1", "u-1", 0, 10).content()).isEmpty();
        assertThat(friendshipService.countFriendsOfUser("u-1", "u-1")).isEqualTo(5L);

        when(friendshipRepository.findFriendshipBetween("u-1", "u-2")).thenReturn(Optional.empty());
        assertThat(friendshipService.getFriendsOfUser("u-1", "u-2", " kiet ", 0, 10).content()).isEmpty();
        assertThat(friendshipService.countFriendsOfUser("u-1", "u-2")).isEqualTo(3L);

        // Mutual friends self vs non-blocked vs blocked
        assertThat(friendshipService.getMutualFriends("u-1", "u-1", 0, 10).content()).isEmpty();
        assertThat(friendshipService.countMutualFriends("u-1", "u-1")).isZero();

        when(friendshipRepository.getMutualFriendProfiles(eq("u-1"), eq("u-2"), any(Pageable.class))).thenReturn(emptyPage);
        when(friendshipRepository.countMutualFriends("u-1", "u-2")).thenReturn(2L);
        assertThat(friendshipService.getMutualFriends("u-1", "u-2", 0, 10).content()).isEmpty();
        assertThat(friendshipService.countMutualFriends("u-1", "u-2")).isEqualTo(2L);

        // Blocked user raises USER_IS_BLOCKED across all viewer queries
        Friendship blocked = Friendship.createInitial("u-1", "u-blocked");
        blocked.setStatus(FriendshipStatus.BLOCKED);
        when(friendshipRepository.findFriendshipBetween("u-1", "u-blocked")).thenReturn(Optional.of(blocked));

        assertThatThrownBy(() -> friendshipService.getFriendsOfUser("u-1", "u-blocked", 0, 10))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.USER_IS_BLOCKED));
        assertThatThrownBy(() -> friendshipService.countFriendsOfUser("u-1", "u-blocked"))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> friendshipService.getMutualFriends("u-1", "u-blocked", 0, 10))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> friendshipService.countMutualFriends("u-1", "u-blocked"))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("getFriendshipStatus maps all 7 relation states accurately")
    void getFriendshipStatus_allStates() {
        assertThat(friendshipService.getFriendshipStatus("u-1", "u-1").status())
                .isEqualTo(FriendshipRelationConstants.SELF);

        when(friendshipRepository.findFriendshipBetween("u-1", "none")).thenReturn(Optional.empty());
        assertThat(friendshipService.getFriendshipStatus("u-1", "none").status())
                .isEqualTo(FriendshipRelationConstants.NONE);

        Friendship accepted = Friendship.createInitial("u-1", "f1");
        accepted.setStatus(FriendshipStatus.ACCEPTED);
        when(friendshipRepository.findFriendshipBetween("u-1", "f1")).thenReturn(Optional.of(accepted));
        assertThat(friendshipService.getFriendshipStatus("u-1", "f1").status())
                .isEqualTo(FriendshipRelationConstants.FRIENDS);

        Friendship blockedByMe = Friendship.createInitial("u-1", "b1");
        blockedByMe.setStatus(FriendshipStatus.BLOCKED);
        when(friendshipRepository.findFriendshipBetween("u-1", "b1")).thenReturn(Optional.of(blockedByMe));
        assertThat(friendshipService.getFriendshipStatus("u-1", "b1").status())
                .isEqualTo(FriendshipRelationConstants.BLOCKED_BY_ME);

        Friendship blockedByTarget = Friendship.createInitial("b2", "u-1");
        blockedByTarget.setStatus(FriendshipStatus.BLOCKED);
        when(friendshipRepository.findFriendshipBetween("u-1", "b2")).thenReturn(Optional.of(blockedByTarget));
        assertThat(friendshipService.getFriendshipStatus("u-1", "b2").status())
                .isEqualTo(FriendshipRelationConstants.BLOCKED_BY_TARGET);

        Friendship mutualBlock = Friendship.createInitial("u-1", "bm");
        mutualBlock.setStatus(FriendshipStatus.BLOCKED_MUTUAL);
        when(friendshipRepository.findFriendshipBetween("u-1", "bm")).thenReturn(Optional.of(mutualBlock));
        assertThat(friendshipService.getFriendshipStatus("u-1", "bm").status())
                .isEqualTo(FriendshipRelationConstants.BLOCKED_MUTUAL);

        Friendship pendingSent = Friendship.createInitial("u-1", "ps");
        when(friendshipRepository.findFriendshipBetween("u-1", "ps")).thenReturn(Optional.of(pendingSent));
        assertThat(friendshipService.getFriendshipStatus("u-1", "ps").status())
                .isEqualTo(FriendshipRelationConstants.PENDING_SENT);

        Friendship pendingRecv = Friendship.createInitial("pr", "u-1");
        when(friendshipRepository.findFriendshipBetween("u-1", "pr")).thenReturn(Optional.of(pendingRecv));
        assertThat(friendshipService.getFriendshipStatus("u-1", "pr").status())
                .isEqualTo(FriendshipRelationConstants.PENDING_RECEIVED);

        Friendship rejected = Friendship.createInitial("u-1", "rj");
        rejected.setStatus(FriendshipStatus.REJECTED);
        when(friendshipRepository.findFriendshipBetween("u-1", "rj")).thenReturn(Optional.of(rejected));
        assertThat(friendshipService.getFriendshipStatus("u-1", "rj").status())
                .isEqualTo(FriendshipRelationConstants.NONE);
    }

    @Test
    @DisplayName("pending requests, sent requests, blocked users/IDs, and suggestions queries work properly")
    void listingAndSuggestionQueries() {
        when(friendshipRepository.getProfilesWithPendingRequest(eq("u-1"), any(Pageable.class))).thenReturn(Page.empty());
        when(friendshipRepository.countPendingFriendRequests("u-1")).thenReturn(4L);
        when(friendshipRepository.getProfilesWithSentRequest(eq("u-1"), any(Pageable.class))).thenReturn(Page.empty());
        when(friendshipRepository.getBlockedProfiles(eq("u-1"), any(Pageable.class))).thenReturn(Page.empty());
        when(friendshipRepository.getBlockedUserIds("u-1")).thenReturn(List.of("b-1", "b-2"));

        FriendSuggestionProjection suggestion = mock(FriendSuggestionProjection.class);
        when(suggestion.getUserId()).thenReturn("s-1");
        when(suggestion.getUsername()).thenReturn("sug");
        when(suggestion.getDisplayName()).thenReturn("Suggested Friend");
        when(suggestion.getIsVerified()).thenReturn(true);
        when(suggestion.getMutualFriendsCount()).thenReturn(3L);
        when(friendshipRepository.findFriendSuggestions(eq("u-1"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(suggestion)));

        assertThat(friendshipService.getProfilesWithPendingRequest("u-1", 0, 10).content()).isEmpty();
        assertThat(friendshipService.countPendingFriendRequests("")).isZero();
        assertThat(friendshipService.countPendingFriendRequests("u-1")).isEqualTo(4L);
        assertThat(friendshipService.getSentFriendRequests("u-1", 0, 10).content()).isEmpty();
        assertThat(friendshipService.getBlockedUsers("u-1", 0, 10).content()).isEmpty();
        assertThat(friendshipService.getBlockedUserIds(" ")).isEmpty();
        assertThat(friendshipService.getBlockedUserIds("u-1")).containsExactlyInAnyOrder("b-1", "b-2");

        var suggestions = friendshipService.getFriendSuggestions("u-1", 0, 10);
        assertThat(suggestions.content()).hasSize(1);
        assertThat(suggestions.content().get(0).userId()).isEqualTo("s-1");
        assertThat(suggestions.content().get(0).mutualFriendsCount()).isEqualTo(3L);
    }
}
