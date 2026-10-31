package com.facebookmini.post.controller;

import com.facebookmini.common.annotation.CurrentUserId;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.dto.CommentResponse;
import com.facebookmini.post.dto.CreateCommentRequest;
import com.facebookmini.post.dto.UpdateCommentRequest;
import com.facebookmini.post.service.PostCommentService;
import com.facebookmini.post.service.PostLikeService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/posts")
@RequiredArgsConstructor
public class PostInteractionController {

    private final PostLikeService postLikeService;
    private final PostCommentService postCommentService;

    @PostMapping("/{postId}/likes")
    public ResponseEntity<ApiResponse<Void>> likePost(
            @PathVariable("postId") String postId,
            @CurrentUserId String userId) {
        postLikeService.likePost(postId, userId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @DeleteMapping("/{postId}/likes")
    public ResponseEntity<ApiResponse<Void>> unlikePost(
            @PathVariable("postId") String postId,
            @CurrentUserId String userId) {
        postLikeService.unlikePost(postId, userId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @GetMapping("/{postId}/likes")
    public ResponseEntity<ApiResponse<PagedResponse<AuthorSummary>>> getPostLikes(
            @PathVariable("postId") String postId,
            @CurrentUserId(required = false) String userId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        var likes = postLikeService.getPostLikes(postId, userId, page, size);
        return ResponseEntity.ok(ApiResponse.success(likes));
    }

    @PostMapping("/{postId}/comments")
    public ResponseEntity<ApiResponse<CommentResponse>> addComment(
            @PathVariable("postId") String postId,
            @CurrentUserId String userId,
            @Valid @RequestBody CreateCommentRequest request) {
        CommentResponse comment = postCommentService.comment(postId, userId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(comment));
    }

    @PutMapping("/{postId}/comments/{commentId}")
    public ResponseEntity<ApiResponse<CommentResponse>> updateComment(
            @PathVariable("postId") String postId,
            @PathVariable("commentId") String commentId,
            @CurrentUserId String userId,
            @Valid @RequestBody UpdateCommentRequest request) {
        CommentResponse comment = postCommentService.updateComment(postId, commentId, userId, request);
        return ResponseEntity.ok(ApiResponse.success(comment));
    }

    @DeleteMapping("/{postId}/comments/{commentId}")
    public ResponseEntity<ApiResponse<Void>> deleteComment(
            @PathVariable("postId") String postId,
            @PathVariable("commentId") String commentId,
            @CurrentUserId String userId) {
        postCommentService.deleteComment(postId, commentId, userId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @GetMapping("/{postId}/comments")
    public ResponseEntity<ApiResponse<PagedResponse<CommentResponse>>> getComments(
            @PathVariable("postId") String postId,
            @CurrentUserId(required = false) String userId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        var comments = postCommentService.getComments(postId, userId, page, size);
        return ResponseEntity.ok(ApiResponse.success(comments));
    }

    @GetMapping("/{postId}/comments/{commentId}")
    public ResponseEntity<ApiResponse<CommentResponse>> getComment(
            @PathVariable("postId") String postId,
            @PathVariable("commentId") String commentId,
            @CurrentUserId(required = false) String userId
    ) {
        CommentResponse comment = postCommentService.getComment(postId, commentId, userId);
        return ResponseEntity.ok(ApiResponse.success(comment));
    }

    @GetMapping("/{postId}/comments/{commentId}/replies")
    public ResponseEntity<ApiResponse<PagedResponse<CommentResponse>>> getReplies(
            @PathVariable("postId") String postId,
            @PathVariable("commentId") String commentId,
            @CurrentUserId(required = false) String userId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        var replies = postCommentService.getReplies(postId, commentId, userId, page, size);
        return ResponseEntity.ok(ApiResponse.success(replies));
    }

    @PostMapping("/{postId}/comments/{commentId}/likes")
    public ResponseEntity<ApiResponse<Void>> likeComment(
            @PathVariable("postId") String postId,
            @PathVariable("commentId") String commentId,
            @CurrentUserId String userId) {
        postLikeService.likeComment(postId, commentId, userId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @DeleteMapping("/{postId}/comments/{commentId}/likes")
    public ResponseEntity<ApiResponse<Void>> unlikeComment(
            @PathVariable("postId") String postId,
            @PathVariable("commentId") String commentId,
            @CurrentUserId String userId) {
        postLikeService.unlikeComment(postId, commentId, userId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @GetMapping("/{postId}/comments/{commentId}/likes")
    public ResponseEntity<ApiResponse<PagedResponse<AuthorSummary>>> getCommentLikes(
            @PathVariable("postId") String postId,
            @PathVariable("commentId") String commentId,
            @CurrentUserId(required = false) String userId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        var likes = postLikeService.getCommentLikes(postId, commentId, userId, page, size);
        return ResponseEntity.ok(ApiResponse.success(likes));
    }

    @GetMapping("/{postId}/comments/{commentId}/likes/count")
    public ResponseEntity<ApiResponse<Long>> getCommentLikesCount(
            @PathVariable("postId") String postId,
            @PathVariable("commentId") String commentId,
            @CurrentUserId(required = false) String userId
    ) {
        long count = postLikeService.getCommentLikesCount(postId, commentId, userId);
        return ResponseEntity.ok(ApiResponse.success(count));
    }

    @GetMapping("/{postId}/likes/count")
    public ResponseEntity<ApiResponse<Long>> getLikesCount(
            @PathVariable("postId") String postId,
            @CurrentUserId(required = false) String userId
    ) {
        long count = postLikeService.getLikesCount(postId, userId);
        return ResponseEntity.ok(ApiResponse.success(count));
    }

    @GetMapping("/{postId}/comments/count")
    public ResponseEntity<ApiResponse<Long>> getCommentsCount(
            @PathVariable("postId") String postId,
            @CurrentUserId(required = false) String userId
    ) {
        long count = postCommentService.getCommentsCount(postId, userId);
        return ResponseEntity.ok(ApiResponse.success(count));
    }
}
