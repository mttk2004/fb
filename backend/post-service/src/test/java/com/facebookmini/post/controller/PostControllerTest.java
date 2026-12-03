package com.facebookmini.post.controller;

import com.facebookmini.common.dto.CursorPagedResponse;
import com.facebookmini.post.dto.CreatePostRequest;
import com.facebookmini.post.dto.PostResponse;
import com.facebookmini.post.dto.TrendingHashtagResponse;
import com.facebookmini.post.dto.UpdatePostRequest;
import com.facebookmini.post.entity.PostVisibility;
import com.facebookmini.post.service.PostService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostControllerTest {

    @Mock
    private PostService postService;

    private PostController controller;

    @BeforeEach
    void setUp() {
        controller = new PostController(postService);
    }

    @Test
    void crudAndFeedEndpoints_delegateCorrectly() {
        PostResponse mockPost = mock(PostResponse.class);
        var createReq = new CreatePostRequest("Hello #Java", PostVisibility.PUBLIC, List.of());
        var updateReq = new UpdatePostRequest("Updated", PostVisibility.FRIENDS_ONLY, List.of());
        var feedPage = CursorPagedResponse.of(List.of(mockPost), "next-cursor", true, 10);
        var trending = List.of(new TrendingHashtagResponse("#Java", 4L));

        when(postService.createPost("u1", createReq)).thenReturn(mockPost);
        when(postService.updatePost("p1", "u1", updateReq)).thenReturn(mockPost);
        when(postService.getNewsFeed("u1", null, 15)).thenReturn(feedPage);
        when(postService.getNewsFeed("u1", "c1", 5)).thenReturn(feedPage);
        when(postService.getTrendingHashtags(6)).thenReturn(trending);
        when(postService.getPostById("p1", "u1")).thenReturn(mockPost);

        assertThat(controller.createPost("u1", createReq).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(controller.updatePost("p1", "u1", updateReq).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.deletePost("p1", "u1").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.getNewsFeed("u1", null, 15, null).getBody().getData().hasMore()).isTrue();
        assertThat(controller.getNewsFeed("u1", "c1", null, 5).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.getTrendingHashtags(6).getBody().getData()).hasSize(1);
        assertThat(controller.getPostById("p1", "u1").getStatusCode()).isEqualTo(HttpStatus.OK);

        verify(postService).deletePost("p1", "u1");
    }
}
