package com.facebookmini.post.controller;

import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.post.dto.AuthorSummary;
import com.facebookmini.post.dto.CommentResponse;
import com.facebookmini.post.dto.CreateCommentRequest;
import com.facebookmini.post.dto.UpdateCommentRequest;
import com.facebookmini.post.service.PostCommentService;
import com.facebookmini.post.service.PostLikeService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostInteractionControllerTest {

    @Mock
    private PostLikeService postLikeService;
    @Mock
    private PostCommentService postCommentService;

    @InjectMocks
    private PostInteractionController controller;

    @Test
    @DisplayName("delegates all post & comment like/unlike/count/list endpoints cleanly")
    void likeAndCountEndpoints() {
        PagedResponse<AuthorSummary> emptyLikes = new PagedResponse<>(List.of(), 0, 20, 0L, 0, true);
        when(postLikeService.getPostLikes("p-1", "u-1", 0, 20)).thenReturn(emptyLikes);
        when(postLikeService.getCommentLikes("p-1", "c-1", "u-1", 0, 20)).thenReturn(emptyLikes);
        when(postLikeService.getCommentLikesCount("p-1", "c-1", "u-1")).thenReturn(4L);
        when(postLikeService.getLikesCount("p-1", "u-1")).thenReturn(9L);
        when(postCommentService.getCommentsCount("p-1", "u-1")).thenReturn(3L);

        assertThat(controller.likePost("p-1", "u-1").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.unlikePost("p-1", "u-1").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.getPostLikes("p-1", "u-1", 0, 20).getBody().getData()).isEqualTo(emptyLikes);
        assertThat(controller.likeComment("p-1", "c-1", "u-1").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.unlikeComment("p-1", "c-1", "u-1").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.getCommentLikes("p-1", "c-1", "u-1", 0, 20).getBody().getData()).isEqualTo(emptyLikes);
        assertThat(controller.getCommentLikesCount("p-1", "c-1", "u-1").getBody().getData()).isEqualTo(4L);
        assertThat(controller.getLikesCount("p-1", "u-1").getBody().getData()).isEqualTo(9L);
        assertThat(controller.getCommentsCount("p-1", "u-1").getBody().getData()).isEqualTo(3L);

        verify(postLikeService).likePost("p-1", "u-1");
        verify(postLikeService).unlikePost("p-1", "u-1");
        verify(postLikeService).likeComment("p-1", "c-1", "u-1");
        verify(postLikeService).unlikeComment("p-1", "c-1", "u-1");
    }

    @Test
    @DisplayName("delegates all comment CRUD and reply endpoints cleanly")
    void commentCrudEndpoints() {
        CommentResponse sample = new CommentResponse(
                "c-1", "p-1", "u-1", null,
                new AuthorSummary("u-1", "kiet", "Kiet", null, true),
                "Hello", 0L, 0L, false, false, Instant.now(), Instant.now()
        );
        PagedResponse<CommentResponse> page = new PagedResponse<>(List.of(sample), 0, 10, 1L, 1, true);

        CreateCommentRequest createReq = new CreateCommentRequest("Hello", null);
        UpdateCommentRequest updateReq = new UpdateCommentRequest("Updated");

        when(postCommentService.comment("p-1", "u-1", createReq)).thenReturn(sample);
        when(postCommentService.updateComment("p-1", "c-1", "u-1", updateReq)).thenReturn(sample);
        when(postCommentService.getComments("p-1", "u-1", 0, 10)).thenReturn(page);
        when(postCommentService.getComment("p-1", "c-1", "u-1")).thenReturn(sample);
        when(postCommentService.getReplies("p-1", "c-1", "u-1", 0, 10)).thenReturn(page);

        assertThat(controller.addComment("p-1", "u-1", createReq).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(controller.updateComment("p-1", "c-1", "u-1", updateReq).getBody().getData()).isEqualTo(sample);
        assertThat(controller.deleteComment("p-1", "c-1", "u-1").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.getComments("p-1", "u-1", 0, 10).getBody().getData()).isEqualTo(page);
        assertThat(controller.getComment("p-1", "c-1", "u-1").getBody().getData()).isEqualTo(sample);
        assertThat(controller.getReplies("p-1", "c-1", "u-1", 0, 10).getBody().getData()).isEqualTo(page);

        verify(postCommentService).deleteComment("p-1", "c-1", "u-1");
    }
}
