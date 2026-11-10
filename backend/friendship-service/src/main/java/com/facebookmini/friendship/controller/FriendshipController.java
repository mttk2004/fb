package com.facebookmini.friendship.controller;

import com.facebookmini.common.annotation.CurrentUserId;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.friendship.dto.FriendProfileResponse;
import com.facebookmini.friendship.dto.FriendSuggestionResponse;
import com.facebookmini.friendship.dto.FriendshipResponse;
import com.facebookmini.friendship.dto.FriendshipStatusResponse;
import com.facebookmini.friendship.service.FriendshipService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Set;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/friends")
public class FriendshipController {

    private final FriendshipService friendshipService;

    @GetMapping
    public ResponseEntity<ApiResponse<PagedResponse<FriendProfileResponse>>> getFriends(
            @CurrentUserId String currentUserId,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        var friends = friendshipService.getFriends(currentUserId, q, page, size);
        return ResponseEntity.ok(ApiResponse.success(friends));
    }

    @GetMapping("/count")
    public ResponseEntity<ApiResponse<Long>> countMyFriends(
            @CurrentUserId String currentUserId
    ) {
        long count = friendshipService.countFriends(currentUserId);
        return ResponseEntity.ok(ApiResponse.success(count));
    }

    @GetMapping("/requests/pending")
    public ResponseEntity<ApiResponse<PagedResponse<FriendProfileResponse>>> getPendingRequests(
            @CurrentUserId String currentUserId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        var profiles = friendshipService.getProfilesWithPendingRequest(currentUserId, page, size);
        return ResponseEntity.ok(ApiResponse.success(profiles));
    }

    @GetMapping("/requests/pending/count")
    public ResponseEntity<ApiResponse<Long>> countPendingFriendRequests(
            @CurrentUserId String currentUserId
    ) {
        long count = friendshipService.countPendingFriendRequests(currentUserId);
        return ResponseEntity.ok(ApiResponse.success(count));
    }

    @GetMapping("/requests/sent")
    public ResponseEntity<ApiResponse<PagedResponse<FriendProfileResponse>>> getSentRequests(
            @CurrentUserId String currentUserId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        var profiles = friendshipService.getSentFriendRequests(currentUserId, page, size);
        return ResponseEntity.ok(ApiResponse.success(profiles));
    }

    @GetMapping("/status/{targetUserId}")
    public ResponseEntity<ApiResponse<FriendshipStatusResponse>> getFriendshipStatus(
            @CurrentUserId String currentUserId,
            @PathVariable String targetUserId
    ) {
        var status = friendshipService.getFriendshipStatus(currentUserId, targetUserId);
        return ResponseEntity.ok(ApiResponse.success(status));
    }

    @GetMapping("/blocks")
    public ResponseEntity<ApiResponse<PagedResponse<FriendProfileResponse>>> getBlockedUsers(
            @CurrentUserId String currentUserId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        var blockedUsers = friendshipService.getBlockedUsers(currentUserId, page, size);
        return ResponseEntity.ok(ApiResponse.success(blockedUsers));
    }

    @GetMapping("/blocks/ids")
    public ResponseEntity<ApiResponse<Set<String>>> getBlockedUserIds(
            @CurrentUserId String currentUserId
    ) {
        var blockedIds = friendshipService.getBlockedUserIds(currentUserId);
        return ResponseEntity.ok(ApiResponse.success(blockedIds));
    }

    @GetMapping("/suggestions")
    public ResponseEntity<ApiResponse<PagedResponse<FriendSuggestionResponse>>> getFriendSuggestions(
            @CurrentUserId String currentUserId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        var suggestions = friendshipService.getFriendSuggestions(currentUserId, page, size);
        return ResponseEntity.ok(ApiResponse.success(suggestions));
    }

    @GetMapping("/{targetUserId}")
    public ResponseEntity<ApiResponse<PagedResponse<FriendProfileResponse>>> getFriendsOfUser(
            @CurrentUserId(required = false) String currentUserId,
            @PathVariable String targetUserId,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        var friends = friendshipService.getFriendsOfUser(currentUserId, targetUserId, q, page, size);
        return ResponseEntity.ok(ApiResponse.success(friends));
    }

    @GetMapping("/{targetUserId}/count")
    public ResponseEntity<ApiResponse<Long>> countFriendsOfUser(
            @CurrentUserId(required = false) String currentUserId,
            @PathVariable String targetUserId
    ) {
        long count = friendshipService.countFriendsOfUser(currentUserId, targetUserId);
        return ResponseEntity.ok(ApiResponse.success(count));
    }

    @GetMapping("/{targetUserId}/mutual")
    public ResponseEntity<ApiResponse<PagedResponse<FriendProfileResponse>>> getMutualFriends(
            @CurrentUserId String currentUserId,
            @PathVariable String targetUserId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        var mutualFriends = friendshipService.getMutualFriends(currentUserId, targetUserId, page, size);
        return ResponseEntity.ok(ApiResponse.success(mutualFriends));
    }

    @GetMapping("/{targetUserId}/mutual/count")
    public ResponseEntity<ApiResponse<Long>> countMutualFriends(
            @CurrentUserId String currentUserId,
            @PathVariable String targetUserId
    ) {
        long count = friendshipService.countMutualFriends(currentUserId, targetUserId);
        return ResponseEntity.ok(ApiResponse.success(count));
    }

    @PostMapping("/requests/{receiverId}")
    public ResponseEntity<ApiResponse<FriendshipResponse>> sendRequest(
            @CurrentUserId String currentUserId,
            @PathVariable String receiverId) {
        var response = friendshipService.sendFriendRequest(currentUserId, receiverId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(response));
    }

    @PostMapping("/requests/{requesterId}/accept")
    public ResponseEntity<ApiResponse<Void>> acceptRequest(
            @CurrentUserId String currentUserId,
            @PathVariable String requesterId) {
        friendshipService.acceptFriendRequest(currentUserId, requesterId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @PostMapping("/requests/{requesterId}/reject")
    public ResponseEntity<ApiResponse<Void>> rejectRequest(
            @CurrentUserId String currentUserId,
            @PathVariable String requesterId) {
        friendshipService.rejectFriendRequest(currentUserId, requesterId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @DeleteMapping({"/requests/{receiverId}", "/requests/{receiverId}/cancel"})
    public ResponseEntity<ApiResponse<Void>> cancelRequest(
            @CurrentUserId String currentUserId,
            @PathVariable String receiverId) {
        friendshipService.cancelFriendRequest(currentUserId, receiverId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @DeleteMapping("/{friendId}")
    public ResponseEntity<ApiResponse<Void>> unfriend(
            @CurrentUserId String currentUserId,
            @PathVariable String friendId) {
        friendshipService.unfriend(currentUserId, friendId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @PostMapping("/blocks/{blockedId}")
    public ResponseEntity<ApiResponse<Void>> block(
            @CurrentUserId String currentUserId,
            @PathVariable String blockedId) {
        friendshipService.block(currentUserId, blockedId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @DeleteMapping("/blocks/{blockedId}")
    public ResponseEntity<ApiResponse<Void>> unblock(
            @CurrentUserId String currentUserId,
            @PathVariable String blockedId) {
        friendshipService.unblock(currentUserId, blockedId);
        return ResponseEntity.ok(ApiResponse.success());
    }
}
