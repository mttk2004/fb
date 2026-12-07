package com.facebookmini.post.controller;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.resolver.CurrentUserIdArgumentResolver;
import com.facebookmini.post.dto.AdminCommentResponse;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.dto.PostResponse;
import com.facebookmini.post.repository.PostRepository;
import com.facebookmini.post.service.PostCommentService;
import com.facebookmini.post.service.PostService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.util.List;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AdminPostControllerTest {

    @Mock
    private PostRepository postRepository;
    @Mock
    private PostService postService;
    @Mock
    private PostCommentService postCommentService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        AdminPostController controller = new AdminPostController(postRepository, postService, postCommentService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setCustomArgumentResolvers(new CurrentUserIdArgumentResolver())
                .build();
    }

    private PostResponse samplePost(String id) {
        AuthorSummary author = new AuthorSummary("u-1", "alice", "Alice", null, true);
        return new PostResponse(id, "u-1", author, "Hello", "PUBLIC", List.of(), 5L, 2L, false, false, Instant.now(), Instant.now());
    }

    @Test
    @DisplayName("GET /api/v1/admin/posts/count returns total post count")
    void getPostCount_returnsCount() throws Exception {
        when(postRepository.count()).thenReturn(42L);

        mockMvc.perform(get("/api/v1/admin/posts/count"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data").value(42));
    }

    @Test
    @DisplayName("GET /api/v1/admin/posts supports pagination query parameters")
    void getAllPosts_returnsPagedPosts() throws Exception {
        PagedResponse<PostResponse> page = new PagedResponse<>(List.of(samplePost("p-1")), 1, 5, 6L, 2, true);
        when(postService.getAllPostsForAdmin(1, 5)).thenReturn(page);

        mockMvc.perform(get("/api/v1/admin/posts").param("page", "1").param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].id").value("p-1"))
                .andExpect(jsonPath("$.data.totalElements").value(6));
    }

    @Test
    @DisplayName("GET /api/v1/admin/posts/{postId} returns post details for moderation")
    void getPostById_returnsPost() throws Exception {
        when(postService.getPostByIdForAdmin("p-9")).thenReturn(samplePost("p-9"));

        mockMvc.perform(get("/api/v1/admin/posts/p-9"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value("p-9"));
    }

    @Test
    @DisplayName("GET /api/v1/admin/posts/{postId}/comments returns comment tree for admin")
    void getPostComments_returnsList() throws Exception {
        AuthorSummary author = new AuthorSummary("u-2", "bob", "Bob", null, false);
        AdminCommentResponse root = new AdminCommentResponse("c-1", "p-9", "u-2", null, author, "Spam", 0L, Instant.now(), null);
        when(postCommentService.getAllCommentsForAdmin("p-9")).thenReturn(List.of(root));

        mockMvc.perform(get("/api/v1/admin/posts/p-9/comments"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value("c-1"))
                .andExpect(jsonPath("$.data[0].replies").isArray());
    }

    @Test
    @DisplayName("DELETE /api/v1/admin/posts/{postId} forwards X-User-Id or falls back to 'system-admin'")
    void deletePost_usesHeaderOrDefaultAdminId() throws Exception {
        mockMvc.perform(delete("/api/v1/admin/posts/p-1")
                        .header(SecurityConstants.USER_ID_HEADER, "admin-system-id"))
                .andExpect(status().isOk());
        verify(postService).deletePostByAdmin("p-1", "admin-system-id");

        mockMvc.perform(delete("/api/v1/admin/posts/p-2"))
                .andExpect(status().isOk());
        verify(postService).deletePostByAdmin("p-2", "system-admin");
    }

    @Test
    @DisplayName("DELETE /api/v1/admin/posts/{postId}/comments/{commentId} forwards X-User-Id or falls back to 'system-admin'")
    void deleteComment_usesHeaderOrDefaultAdminId() throws Exception {
        mockMvc.perform(delete("/api/v1/admin/posts/p-1/comments/c-1")
                        .header(SecurityConstants.USER_ID_HEADER, "admin-system-id"))
                .andExpect(status().isOk());
        verify(postCommentService).deleteCommentByAdmin("p-1", "c-1", "admin-system-id");

        mockMvc.perform(delete("/api/v1/admin/posts/p-1/comments/c-2"))
                .andExpect(status().isOk());
        verify(postCommentService).deleteCommentByAdmin("p-1", "c-2", "system-admin");
    }
}
