package com.facebookmini.post.controller;

import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.post.dto.PostResponse;
import com.facebookmini.post.service.PostService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.util.Collections;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserPostControllerTest {

    @Mock
    private PostService postService;

    private UserPostController userPostController;

    @BeforeEach
    void setUp() {
        userPostController = new UserPostController(postService);
    }

    @Test
    @DisplayName("getUserPosts with 'me' alias and unauthenticated user (null currentUserId) throws UNAUTHORIZED")
    void getUserPosts_withMeAlias_whenUnauthenticated_shouldThrowUnauthorized() {
        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> userPostController.getUserPosts("me", null, 0, 10)
        );

        assertEquals(ErrorCode.UNAUTHORIZED, ex.getErrorCode());
        verifyNoInteractions(postService);
    }

    @Test
    @DisplayName("getUserPosts with case-insensitive 'ME' alias and unauthenticated user throws UNAUTHORIZED")
    void getUserPosts_withMeAliasCaseInsensitive_whenUnauthenticated_shouldThrowUnauthorized() {
        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> userPostController.getUserPosts("ME", "", 0, 10)
        );

        assertEquals(ErrorCode.UNAUTHORIZED, ex.getErrorCode());
        verifyNoInteractions(postService);
    }

    @Test
    @DisplayName("getUserPosts with 'me' alias and authenticated user delegates with currentUserId as targetUserId")
    void getUserPosts_withMeAlias_whenAuthenticated_shouldDelegateToPostService() {
        PagedResponse<PostResponse> expectedResponse = new PagedResponse<>(
                Collections.emptyList(), 0, 10, 0, 0, true
        );
        when(postService.getUserPosts("user-123", "user-123", 0, 10)).thenReturn(expectedResponse);

        ResponseEntity<ApiResponse<PagedResponse<PostResponse>>> response =
                userPostController.getUserPosts("me", "user-123", 0, 10);

        assertNotNull(response);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals(expectedResponse, response.getBody().getData());
        verify(postService).getUserPosts("user-123", "user-123", 0, 10);
    }

    @Test
    @DisplayName("getUserPosts with specific userId and unauthenticated guest delegates to postService")
    void getUserPosts_withSpecificUser_whenUnauthenticated_shouldDelegateToPostService() {
        PagedResponse<PostResponse> expectedResponse = new PagedResponse<>(
                Collections.emptyList(), 0, 10, 0, 0, true
        );
        when(postService.getUserPosts("user-456", null, 0, 10)).thenReturn(expectedResponse);

        ResponseEntity<ApiResponse<PagedResponse<PostResponse>>> response =
                userPostController.getUserPosts("user-456", null, 0, 10);

        assertNotNull(response);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        verify(postService).getUserPosts("user-456", null, 0, 10);
    }

    @Test
    @DisplayName("getMyPosts delegates to postService with currentUserId as both target and viewer")
    void getMyPosts_shouldDelegateToPostService() {
        PagedResponse<PostResponse> expectedResponse = new PagedResponse<>(
                Collections.emptyList(), 0, 10, 0, 0, true
        );
        when(postService.getUserPosts("user-123", "user-123", 0, 10)).thenReturn(expectedResponse);

        ResponseEntity<ApiResponse<PagedResponse<PostResponse>>> response =
                userPostController.getMyPosts("user-123", 0, 10);

        assertNotNull(response);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        verify(postService).getUserPosts("user-123", "user-123", 0, 10);
    }
}
