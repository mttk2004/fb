package com.facebookmini.search.controller;

import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.search.dto.UserSearchResponse;
import com.facebookmini.search.service.UserSearchService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserSearchControllerTest {

    @Mock
    private UserSearchService userSearchService;

    @InjectMocks
    private UserSearchController userSearchController;

    @Test
    @DisplayName("searchUsers should return PagedResponse of UserSearchResponse")
    void searchUsers_success() {
        UserSearchResponse user = new UserSearchResponse(
                "user-1",
                "user-1",
                "kiettest",
                "Kiet Test",
                "http://example.com/avatar.png",
                true
        );

        PagedResponse<UserSearchResponse> pagedResponse = new PagedResponse<>(
                List.of(user), 0, 20, 1, 1, true
        );

        when(userSearchService.searchUsers("kiet", "viewer-1", 0, 20))
                .thenReturn(pagedResponse);

        ResponseEntity<ApiResponse<PagedResponse<UserSearchResponse>>> response =
                userSearchController.searchUsers("viewer-1", "kiet", 0, 20);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getData().content()).hasSize(1);
        assertThat(response.getBody().getData().content().get(0).username()).isEqualTo("kiettest");
        assertThat(response.getBody().getData().content().get(0).isVerified()).isTrue();
        verify(userSearchService).searchUsers("kiet", "viewer-1", 0, 20);
    }
}
