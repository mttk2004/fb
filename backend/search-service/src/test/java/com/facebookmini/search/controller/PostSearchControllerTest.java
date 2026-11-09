package com.facebookmini.search.controller;

import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.search.dto.PostSearchResponse;
import com.facebookmini.search.service.PostSearchService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PostSearchControllerTest {

    @Mock
    private PostSearchService postSearchService;

    @InjectMocks
    private PostSearchController postSearchController;

    @Test
    @DisplayName("searchPosts should return PagedResponse of PostSearchResponse")
    void searchPosts_success() {
        PostSearchResponse post = new PostSearchResponse(
                "post-1",
                "user-1",
                "John Doe",
                "http://example.com/avatar.png",
                List.of("http://example.com/image.png"),
                "Hello world",
                "PUBLIC",
                Instant.now()
        );

        PagedResponse<PostSearchResponse> pagedResponse = new PagedResponse<>(
                List.of(post), 0, 20, 1, 1, true
        );

        when(postSearchService.searchPublicPosts("hello", "viewer-1", 0, 20))
                .thenReturn(pagedResponse);

        ResponseEntity<ApiResponse<PagedResponse<PostSearchResponse>>> response =
                postSearchController.searchPosts("viewer-1", "hello", 0, 20);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getData().content()).hasSize(1);
        assertThat(response.getBody().getData().content().get(0).content()).isEqualTo("Hello world");
        verify(postSearchService).searchPublicPosts("hello", "viewer-1", 0, 20);
    }
}
