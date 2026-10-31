package com.facebookmini.post.controller;

import com.facebookmini.common.annotation.CurrentUserId;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.post.dto.PostResponse;
import com.facebookmini.post.service.PostService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserPostController {

    private static final String ME_ALIAS = "me";

    private final PostService postService;

    /**
     * Lấy danh sách bài viết của chính người dùng hiện tại: GET /api/v1/users/me/posts
     */
    @GetMapping("/me/posts")
    public ResponseEntity<ApiResponse<PagedResponse<PostResponse>>> getMyPosts(
            @CurrentUserId String currentUserId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        PagedResponse<PostResponse> posts = postService.getUserPosts(currentUserId, currentUserId, page, size);
        return ResponseEntity.ok(ApiResponse.success(posts));
    }

    /**
     * Chuẩn RESTful phân cấp tài nguyên: GET /api/v1/users/{userId}/posts
     */
    @GetMapping("/{userId}/posts")
    public ResponseEntity<ApiResponse<PagedResponse<PostResponse>>> getUserPosts(
            @PathVariable("userId") String userId,
            @CurrentUserId(required = false) String currentUserId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        String targetUserId;
        if (ME_ALIAS.equalsIgnoreCase(userId)) {
            if (currentUserId == null || currentUserId.isBlank()) {
                throw new BusinessException(ErrorCode.UNAUTHORIZED);
            }
            targetUserId = currentUserId;
        } else {
            targetUserId = userId;
        }
        PagedResponse<PostResponse> posts = postService.getUserPosts(targetUserId, currentUserId, page, size);
        return ResponseEntity.ok(ApiResponse.success(posts));
    }
}
