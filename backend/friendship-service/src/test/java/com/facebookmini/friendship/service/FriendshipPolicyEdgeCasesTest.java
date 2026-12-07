package com.facebookmini.friendship.service;

import com.facebookmini.common.constant.FriendshipRelationConstants;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.event.FriendshipAction;
import com.facebookmini.common.event.FriendshipChangedEvent;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.friendship.dto.FriendSuggestionProjection;
import com.facebookmini.friendship.dto.FriendSuggestionResponse;
import com.facebookmini.friendship.dto.FriendshipResponse;
import com.facebookmini.friendship.entity.Friendship;
import com.facebookmini.friendship.entity.FriendshipOutboxEvent;
import com.facebookmini.friendship.entity.FriendshipStatus;
import com.facebookmini.friendship.entity.UserProfileCache;
import com.facebookmini.friendship.repository.FriendshipOutboxEventRepository;
import com.facebookmini.friendship.repository.FriendshipRepository;
import com.facebookmini.friendship.repository.UserProfileCacheRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FriendshipPolicyEdgeCasesTest {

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

    private FriendshipService service;

    @BeforeEach
    void setUp() {
        service = new FriendshipService(
                friendshipRepository,
                userProfileCacheRepository,
                outboxEventRepository,
                outboxHelper,
                eventPublisher
        );
        ReflectionTestUtils.setField(service, "maxFriendsLimit", 5000L);
    }

    private Friendship fs(String req, String rec, FriendshipStatus status) {
        Friendship f = new Friendship();
        f.setId("fs-1");
        f.setRequesterId(req);
        f.setReceiverId(rec);
        f.setStatus(status);
        return f;
    }

    @Test
    @DisplayName("sendFriendRequest enforces 5000 friend limit for both requester and receiver")
    void sendFriendRequest_enforcesMaxFriendsLimitBothSides() {
        when(friendshipRepository.countFriends("u-1")).thenReturn(5000L);
        assertThatThrownBy(() -> service.sendFriendRequest("u-1", "u-2"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FRIEND_LIMIT_EXCEEDED);

        when(friendshipRepository.countFriends("u-1")).thenReturn(10L);
        when(friendshipRepository.countFriends("u-2")).thenReturn(5000L);
        assertThatThrownBy(() -> service.sendFriendRequest("u-1", "u-2"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FRIEND_LIMIT_EXCEEDED);
    }

    @Test
    @DisplayName("sendFriendRequest auto-accepts reverse PENDING request and emits FRIENDED + FRIEND_ACCEPTED events")
    void sendFriendRequest_reversePendingAutoAccepts() {
        Friendship reversePending = fs("u-2", "u-1", FriendshipStatus.PENDING);
        when(friendshipRepository.countFriends(anyString())).thenReturn(5L);
        when(friendshipRepository.findFriendshipBetween("u-1", "u-2")).thenReturn(Optional.of(reversePending));
        when(friendshipRepository.save(reversePending)).thenReturn(reversePending);
        UserProfileCache actor = new UserProfileCache();
        actor.setUserId("u-1");
        actor.setDisplayName("Minh");
        actor.setAvatarUrl("av.png");
        when(userProfileCacheRepository.findById("u-1")).thenReturn(Optional.of(actor));
        when(outboxHelper.buildEvent(any(), anyString(), anyString(), any(OutboxEventType.class), any()))
                .thenReturn(new FriendshipOutboxEvent());

        FriendshipResponse res = service.sendFriendRequest("u-1", "u-2");
        assertThat(res.status()).isEqualTo(FriendshipStatus.ACCEPTED.name());

        ArgumentCaptor<Object> payloadCaptor = ArgumentCaptor.forClass(Object.class);
        verify(outboxHelper, times(2)).buildEvent(any(), anyString(), anyString(), any(OutboxEventType.class), payloadCaptor.capture());
        assertThat(payloadCaptor.getAllValues().get(0))
                .isEqualTo(new FriendshipChangedEvent("u-1", "u-2", FriendshipAction.FRIENDED));
        NotificationEvent notif = (NotificationEvent) payloadCaptor.getAllValues().get(1);
        assertThat(notif.actionType()).isEqualTo(NotificationType.FRIEND_ACCEPTED);
        assertThat(notif.recipientId()).isEqualTo("u-2");
    }

    @Test
    @DisplayName("acceptFriendRequest enforces 5000 friend limit for both sides and forbids requester self-accepting")
    void acceptFriendRequest_limitAndRoleGuards() {
        when(friendshipRepository.countFriends("u-2")).thenReturn(5000L);
        assertThatThrownBy(() -> service.acceptFriendRequest("u-2", "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FRIEND_LIMIT_EXCEEDED);

        when(friendshipRepository.countFriends("u-2")).thenReturn(10L);
        when(friendshipRepository.countFriends("u-1")).thenReturn(5000L);
        assertThatThrownBy(() -> service.acceptFriendRequest("u-2", "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FRIEND_LIMIT_EXCEEDED);

        when(friendshipRepository.countFriends("u-1")).thenReturn(10L);
        when(friendshipRepository.findFriendshipBetween("u-1", "u-2"))
                .thenReturn(Optional.of(fs("u-1", "u-2", FriendshipStatus.PENDING)));
        assertThatThrownBy(() -> service.acceptFriendRequest("u-1", "u-2"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    @DisplayName("BLOCKED_MUTUAL partial unblock by original requester swaps blocker ownership and keeps BLOCKED active")
    void unblock_mutualByOriginalRequesterSwapsOwnershipWithoutDeleting() {
        Friendship mutual = fs("alice", "bob", FriendshipStatus.BLOCKED_MUTUAL);
        when(friendshipRepository.findFriendshipBetween("alice", "bob")).thenReturn(Optional.of(mutual));
        when(outboxHelper.buildEvent(any(), anyString(), anyString(), any(OutboxEventType.class), any()))
                .thenReturn(new FriendshipOutboxEvent());

        service.unblock("alice", "bob");

        assertThat(mutual.getStatus()).isEqualTo(FriendshipStatus.BLOCKED);
        assertThat(mutual.getRequesterId()).isEqualTo("bob");
        assertThat(mutual.getReceiverId()).isEqualTo("alice");
        assertThat(mutual.isDeleted()).isFalse();
        verify(friendshipRepository).save(mutual);
        verify(outboxHelper).buildEvent(
                any(), anyString(), eq("alice"), eq(OutboxEventType.FRIENDSHIP_CHANGED),
                eq(new FriendshipChangedEvent("alice", "bob", FriendshipAction.UNBLOCKED))
        );
    }

    @Test
    @DisplayName("BLOCKED_MUTUAL partial unblock by second blocker preserves requester; third party gets FORBIDDEN")
    void unblock_mutualByReceiverPreservesRequesterAndBlocksThirdParty() {
        Friendship mutual = fs("alice", "bob", FriendshipStatus.BLOCKED_MUTUAL);
        when(friendshipRepository.findFriendshipBetween("bob", "alice")).thenReturn(Optional.of(mutual));
        when(outboxHelper.buildEvent(any(), anyString(), anyString(), any(OutboxEventType.class), any()))
                .thenReturn(new FriendshipOutboxEvent());

        service.unblock("bob", "alice");

        assertThat(mutual.getStatus()).isEqualTo(FriendshipStatus.BLOCKED);
        assertThat(mutual.getRequesterId()).isEqualTo("alice");
        assertThat(mutual.getReceiverId()).isEqualTo("bob");
        assertThat(mutual.isDeleted()).isFalse();

        Friendship mutual2 = fs("alice", "bob", FriendshipStatus.BLOCKED_MUTUAL);
        assertThatThrownBy(() -> mutual2.getStatus().handleUnblock(mutual2, "charlie"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    @DisplayName("Unilateral BLOCKED forbids blocked target from unblocking and transitions to BLOCKED_MUTUAL on counter-block")
    void blockAndUnblock_unilateralTransitions() {
        assertThatThrownBy(() -> service.unblock("alice", "alice"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.USER_NOT_BLOCKED);

        Friendship unilateral = fs("alice", "bob", FriendshipStatus.BLOCKED);
        when(friendshipRepository.findFriendshipBetween("bob", "alice")).thenReturn(Optional.of(unilateral));
        assertThatThrownBy(() -> service.unblock("bob", "alice"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FORBIDDEN);

        // Counter-block turns unilateral BLOCKED into BLOCKED_MUTUAL
        when(outboxHelper.buildEvent(any(), anyString(), anyString(), any(OutboxEventType.class), any()))
                .thenReturn(new FriendshipOutboxEvent());
        service.block("bob", "alice");
        assertThat(unilateral.getStatus()).isEqualTo(FriendshipStatus.BLOCKED_MUTUAL);
    }

    @Test
    @DisplayName("REJECTED cooldown blocks same requester within 24h, allows after 24h, and allows reverse request immediately")
    void rejectedCooldown_policyBranches() {
        Friendship recentReject = fs("alice", "bob", FriendshipStatus.REJECTED);
        recentReject.setUpdatedAt(Instant.now().minus(2, ChronoUnit.HOURS));
        assertThatThrownBy(() -> recentReject.processSendRequest("alice", "bob"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FRIEND_REQUEST_COOLDOWN);

        // Reverse request from rejector succeeds immediately
        recentReject.processSendRequest("bob", "alice");
        assertThat(recentReject.getStatus()).isEqualTo(FriendshipStatus.PENDING);
        assertThat(recentReject.getRequesterId()).isEqualTo("bob");
        assertThat(recentReject.getReceiverId()).isEqualTo("alice");

        // After 24h original requester can resend
        Friendship oldReject = fs("alice", "bob", FriendshipStatus.REJECTED);
        oldReject.setCreatedAt(Instant.now().minus(25, ChronoUnit.HOURS));
        oldReject.processSendRequest("alice", "bob");
        assertThat(oldReject.getStatus()).isEqualTo(FriendshipStatus.PENDING);
    }

    @Test
    @DisplayName("countFriendsOfUser, getMutualFriends, countMutualFriends enforce self shortcuts and block guards")
    void queryEndpoints_selfAndBlockGuards() {
        when(friendshipRepository.countFriends("alice")).thenReturn(12L);
        assertThat(service.countFriendsOfUser("alice", "alice")).isEqualTo(12L);
        assertThat(service.countMutualFriends("alice", "alice")).isZero();
        assertThat(service.getMutualFriends("alice", "alice", 0, 10).content()).isEmpty();
        assertThat(service.getBlockedUserIds("   ")).isEmpty();

        Friendship blocked = fs("bob", "alice", FriendshipStatus.BLOCKED_MUTUAL);
        when(friendshipRepository.findFriendshipBetween("alice", "bob")).thenReturn(Optional.of(blocked));
        assertThatThrownBy(() -> service.countFriendsOfUser("alice", "bob"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.USER_IS_BLOCKED);
        assertThatThrownBy(() -> service.getMutualFriends("alice", "bob", 0, 10))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.USER_IS_BLOCKED);
        assertThatThrownBy(() -> service.countMutualFriends("alice", "bob"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.USER_IS_BLOCKED);
    }

    @Test
    @DisplayName("getFriendshipStatus maps all relationship states accurately and getFriendSuggestions defaults null mutualCount to 0")
    void statusMappingAndSuggestions() {
        assertThat(service.getFriendshipStatus("a", "a").status()).isEqualTo(FriendshipRelationConstants.SELF);

        when(friendshipRepository.findFriendshipBetween("a", "b")).thenReturn(Optional.of(fs("a", "b", FriendshipStatus.ACCEPTED)));
        assertThat(service.getFriendshipStatus("a", "b").status()).isEqualTo(FriendshipRelationConstants.FRIENDS);

        when(friendshipRepository.findFriendshipBetween("a", "b")).thenReturn(Optional.of(fs("a", "b", FriendshipStatus.BLOCKED)));
        assertThat(service.getFriendshipStatus("a", "b").status()).isEqualTo(FriendshipRelationConstants.BLOCKED_BY_ME);

        when(friendshipRepository.findFriendshipBetween("a", "b")).thenReturn(Optional.of(fs("b", "a", FriendshipStatus.BLOCKED)));
        assertThat(service.getFriendshipStatus("a", "b").status()).isEqualTo(FriendshipRelationConstants.BLOCKED_BY_TARGET);

        when(friendshipRepository.findFriendshipBetween("a", "b")).thenReturn(Optional.of(fs("b", "a", FriendshipStatus.BLOCKED_MUTUAL)));
        assertThat(service.getFriendshipStatus("a", "b").status()).isEqualTo(FriendshipRelationConstants.BLOCKED_MUTUAL);

        when(friendshipRepository.findFriendshipBetween("a", "b")).thenReturn(Optional.of(fs("a", "b", FriendshipStatus.PENDING)));
        assertThat(service.getFriendshipStatus("a", "b").status()).isEqualTo(FriendshipRelationConstants.PENDING_SENT);

        when(friendshipRepository.findFriendshipBetween("a", "b")).thenReturn(Optional.of(fs("b", "a", FriendshipStatus.PENDING)));
        assertThat(service.getFriendshipStatus("a", "b").status()).isEqualTo(FriendshipRelationConstants.PENDING_RECEIVED);

        when(friendshipRepository.findFriendshipBetween("a", "b")).thenReturn(Optional.of(fs("a", "b", FriendshipStatus.REJECTED)));
        assertThat(service.getFriendshipStatus("a", "b").status()).isEqualTo(FriendshipRelationConstants.NONE);

        FriendSuggestionProjection proj = mock(FriendSuggestionProjection.class);
        when(proj.getUserId()).thenReturn("u-sug");
        when(proj.getUsername()).thenReturn("sug");
        when(proj.getDisplayName()).thenReturn(null);
        when(proj.getIsVerified()).thenReturn(null);
        when(proj.getMutualFriendsCount()).thenReturn(null);
        when(friendshipRepository.findFriendSuggestions(eq("a"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(proj)));

        PagedResponse<FriendSuggestionResponse> suggestions = service.getFriendSuggestions("a", 0, 5);
        assertThat(suggestions.content()).hasSize(1);
        assertThat(suggestions.content().getFirst().mutualFriendsCount()).isZero();
        assertThat(suggestions.content().getFirst().isVerified()).isFalse();
    }
}
