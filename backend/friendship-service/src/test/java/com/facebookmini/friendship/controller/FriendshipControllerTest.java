package com.facebookmini.friendship.controller;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.friendship.dto.FriendProfileResponse;
import com.facebookmini.friendship.dto.FriendSuggestionResponse;
import com.facebookmini.friendship.dto.FriendshipResponse;
import com.facebookmini.friendship.dto.FriendshipStatusResponse;
import com.facebookmini.friendship.entity.FriendshipStatus;
import com.facebookmini.friendship.service.FriendshipService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FriendshipControllerTest {

    @Mock
    private FriendshipService friendshipService;

    private FriendshipController controller;

    @BeforeEach
    void setUp() {
        controller = new FriendshipController(friendshipService);
    }

    @Test
    void queryEndpoints_delegateCorrectlyToService() {
        var emptyFriends = new PagedResponse<FriendProfileResponse>(List.of(), 0, 20, 0, 0, true);
        var emptySuggestions = new PagedResponse<FriendSuggestionResponse>(List.of(), 0, 20, 0, 0, true);

        when(friendshipService.getFriends("u1", "nam", 0, 20)).thenReturn(emptyFriends);
        when(friendshipService.countFriends("u1")).thenReturn(5L);
        when(friendshipService.getProfilesWithPendingRequest("u1", 0, 20)).thenReturn(emptyFriends);
        when(friendshipService.countPendingFriendRequests("u1")).thenReturn(2L);
        when(friendshipService.getSentFriendRequests("u1", 0, 20)).thenReturn(emptyFriends);
        when(friendshipService.getFriendshipStatus("u1", "u2")).thenReturn(new FriendshipStatusResponse("u2", "FRIENDS"));
        when(friendshipService.getBlockedUsers("u1", 0, 20)).thenReturn(emptyFriends);
        when(friendshipService.getBlockedUserIds("u1")).thenReturn(Set.of("u9"));
        when(friendshipService.getFriendSuggestions("u1", 0, 20)).thenReturn(emptySuggestions);
        when(friendshipService.getFriendsOfUser("u1", "u2", null, 0, 20)).thenReturn(emptyFriends);
        when(friendshipService.countFriendsOfUser("u1", "u2")).thenReturn(4L);
        when(friendshipService.getMutualFriends("u1", "u2", 0, 20)).thenReturn(emptyFriends);
        when(friendshipService.countMutualFriends("u1", "u2")).thenReturn(3L);

        assertThat(controller.getFriends("u1", "nam", 0, 20).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.countMyFriends("u1").getBody().getData()).isEqualTo(5L);
        assertThat(controller.getPendingRequests("u1", 0, 20).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.countPendingFriendRequests("u1").getBody().getData()).isEqualTo(2L);
        assertThat(controller.getSentRequests("u1", 0, 20).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.getFriendshipStatus("u1", "u2").getBody().getData().status()).isEqualTo("FRIENDS");
        assertThat(controller.getBlockedUsers("u1", 0, 20).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.getBlockedUserIds("u1").getBody().getData()).containsExactly("u9");
        assertThat(controller.getFriendSuggestions("u1", 0, 20).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.getFriendsOfUser("u1", "u2", null, 0, 20).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.countFriendsOfUser("u1", "u2").getBody().getData()).isEqualTo(4L);
        assertThat(controller.getMutualFriends("u1", "u2", 0, 20).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.countMutualFriends("u1", "u2").getBody().getData()).isEqualTo(3L);
    }

    @Test
    void mutationEndpoints_delegateCorrectlyToService() {
        var created = new FriendshipResponse("f1", "u1", "u2", "PENDING", Instant.now());
        when(friendshipService.sendFriendRequest("u1", "u2")).thenReturn(created);

        assertThat(controller.sendRequest("u1", "u2").getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(controller.acceptRequest("u2", "u1").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.rejectRequest("u2", "u1").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.cancelRequest("u1", "u2").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.unfriend("u1", "u2").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.block("u1", "u9").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.unblock("u1", "u9").getStatusCode()).isEqualTo(HttpStatus.OK);

        verify(friendshipService).acceptFriendRequest("u2", "u1");
        verify(friendshipService).rejectFriendRequest("u2", "u1");
        verify(friendshipService).cancelFriendRequest("u1", "u2");
        verify(friendshipService).unfriend("u1", "u2");
        verify(friendshipService).block("u1", "u9");
        verify(friendshipService).unblock("u1", "u9");
    }
}
