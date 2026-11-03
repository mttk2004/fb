package com.facebookmini.post.controller;

import com.facebookmini.common.annotation.CurrentUserId;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.post.dto.PostResponse;
import com.facebookmini.post.repository.PostRepository;
import com.facebookmini.post.service.PostService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/posts")
@RequiredArgsConstructor
@Slf4j
public class AdminPostController {

    private final PostRepository postRepository;
    private final PostService postService;

    @GetMapping("/count")
    public ResponseEntity<ApiResponse<Long>> getPostCount() {
        long count = postRepository.count();
        return ResponseEntity.ok(ApiResponse.success(count));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<PagedResponse<PostResponse>>> getAllPosts(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        PagedResponse<PostResponse> posts = postService.getAllPostsForAdmin(page, size);
        return ResponseEntity.ok(ApiResponse.success(posts));
    }

    @DeleteMapping("/{postId}")
    public ResponseEntity<ApiResponse<Void>> deletePost(
            @PathVariable String postId,
            @CurrentUserId(required = false) String adminId
    ) {
        String effectiveAdminId = adminId != null ? adminId : "system-admin";
        postService.deletePostByAdmin(postId, effectiveAdminId);
        log.info("Admin {} đã xóa bài viết vi phạm: postId={}", effectiveAdminId, postId);
        return ResponseEntity.ok(ApiResponse.success(null));
    }
}
