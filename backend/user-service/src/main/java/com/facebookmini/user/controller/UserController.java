package com.facebookmini.user.controller;


import com.facebookmini.common.annotation.CurrentUserId;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.user.dto.BatchUserRequest;
import com.facebookmini.user.dto.UpdateAvatarRequest;
import com.facebookmini.user.dto.UpdateCoverRequest;
import com.facebookmini.user.dto.UpdateProfileRequest;
import com.facebookmini.user.dto.UserProfileResponse;
import com.facebookmini.user.service.UserProfileService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
@Validated
public class UserController {

    private final UserProfileService userProfileService;

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserProfileResponse>> getMyProfile(
            @CurrentUserId String userId
    ) {
        UserProfileResponse me = userProfileService.getProfile(userId, userId);
        return ResponseEntity.ok(ApiResponse.success(me));
    }

    @PostMapping("/batch")
    public ResponseEntity<ApiResponse<List<UserProfileResponse>>> getBatchProfiles(
            @Valid @RequestBody BatchUserRequest request,
            @CurrentUserId(required = false) String currentUserId
    ) {
        List<UserProfileResponse> profiles = userProfileService.getBatchProfiles(request.userIds(), currentUserId);
        return ResponseEntity.ok(ApiResponse.success(profiles));
    }

    @GetMapping("/username/{username}")
    public ResponseEntity<ApiResponse<UserProfileResponse>> getProfileByUsername(
            @PathVariable String username,
            @CurrentUserId(required = false) String currentUserId
    ) {
        UserProfileResponse profile = userProfileService.getProfileByUsername(username, currentUserId);
        return ResponseEntity.ok(ApiResponse.success(profile));
    }

    @GetMapping("/{userId}")
    public ResponseEntity<ApiResponse<UserProfileResponse>> getUserProfile(
            @PathVariable String userId,
            @CurrentUserId(required = false) String currentUserId
    ) {
        UserProfileResponse profile = userProfileService.getProfile(userId, currentUserId);
        return ResponseEntity.ok(ApiResponse.success(profile));
    }


    @PutMapping("/me")
    public ResponseEntity<ApiResponse<UserProfileResponse>> updateMyProfile(
            @CurrentUserId String userId,
            @Valid @RequestBody UpdateProfileRequest request
    ) {
        UserProfileResponse me = userProfileService.updateProfile(userId, request);
        return ResponseEntity.ok(ApiResponse.success(me));
    }

    @PatchMapping("/me/avatar")
    public ResponseEntity<ApiResponse<UserProfileResponse>> updateAvatar(
            @CurrentUserId String userId,
            @Valid @RequestBody UpdateAvatarRequest request
    ) {
        UserProfileResponse me = userProfileService.updateAvatar(userId, request);
        return ResponseEntity.ok(ApiResponse.success(me));
    }

    @PatchMapping("/me/cover")
    public ResponseEntity<ApiResponse<UserProfileResponse>> updateCover(
            @CurrentUserId String userId,
            @Valid @RequestBody UpdateCoverRequest request
    ) {
        UserProfileResponse me = userProfileService.updateCover(userId, request);
        return ResponseEntity.ok(ApiResponse.success(me));
    }
}
