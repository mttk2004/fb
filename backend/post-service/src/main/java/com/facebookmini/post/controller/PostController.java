package com.facebookmini.post.controller;

import com.facebookmini.common.annotation.CurrentUserId;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.CursorPagedResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.post.constant.PostConstants;
import com.facebookmini.post.dto.CreatePostRequest;
import com.facebookmini.post.dto.PostResponse;
import com.facebookmini.post.dto.TrendingHashtagResponse;
import com.facebookmini.post.dto.UpdatePostRequest;
import com.facebookmini.post.service.PostService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/posts")
@RequiredArgsConstructor
public class PostController {

    private final PostService postService;

    @PostMapping
    public ResponseEntity<ApiResponse<PostResponse>> createPost(
            @CurrentUserId String userId,
            @Valid @RequestBody CreatePostRequest request
    ) {
        PostResponse response = postService.createPost(userId, request);
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(ApiResponse.created(response));
    }

    @PutMapping("/{postId}")
    public ResponseEntity<ApiResponse<PostResponse>> updatePost(
            @PathVariable("postId") String postId,
            @CurrentUserId String userId,
            @Valid @RequestBody UpdatePostRequest request
    ) {
        PostResponse response = postService.updatePost(postId, userId, request);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @DeleteMapping("/{postId}")
    public ResponseEntity<ApiResponse<Void>> deletePost(
            @PathVariable("postId") String postId,
            @CurrentUserId String userId
    ) {
        postService.deletePost(postId, userId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @GetMapping("/feed")
    public ResponseEntity<ApiResponse<CursorPagedResponse<PostResponse>>> getNewsFeed(
            @CurrentUserId String userId,
            @RequestParam(value = "cursor", required = false) String cursor,
            @RequestParam(value = "size", required = false) Integer size,
            @RequestParam(value = "limit", required = false) Integer limit
    ) {
        int resolvedSize = (size != null) ? size : (limit != null ? limit : PostConstants.DEFAULT_FEED_SIZE);
        CursorPagedResponse<PostResponse> feed = postService.getNewsFeed(userId, cursor, resolvedSize);
        return ResponseEntity.ok(ApiResponse.success(feed));
    }

    @GetMapping("/trending-hashtags")
    public ResponseEntity<ApiResponse<List<TrendingHashtagResponse>>> getTrendingHashtags(
            @RequestParam(value = "limit", defaultValue = "6") int limit
    ) {
        List<TrendingHashtagResponse> hashtags = postService.getTrendingHashtags(limit);
        return ResponseEntity.ok(ApiResponse.success(hashtags));
    }

    @GetMapping("/{postId}")
    public ResponseEntity<ApiResponse<PostResponse>> getPostById(
            @PathVariable("postId") String postId,
            @CurrentUserId(required = false) String currentUserId
    ) {
        PostResponse post = postService.getPostById(postId, currentUserId);
        return ResponseEntity.ok(ApiResponse.success(post));
    }
}
