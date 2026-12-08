package com.orbi.search.controller;

import com.orbi.common.annotation.CurrentUserId;
import com.orbi.common.dto.ApiResponse;
import com.orbi.common.dto.PagedResponse;
import com.orbi.search.dto.UserSearchResponse;
import com.orbi.search.service.UserSearchService;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/search")
@RequiredArgsConstructor
@Validated
public class UserSearchController {

    private final UserSearchService userSearchService;

    /**
     * Tìm kiếm người dùng toàn cục trên Elasticsearch: GET /api/v1/search/users?q=...
     */
    @GetMapping("/users")
    public ResponseEntity<ApiResponse<PagedResponse<UserSearchResponse>>> searchUsers(
            @CurrentUserId(required = false) String currentUserId,
            @RequestParam("q") @NotBlank(message = "Từ khóa tìm kiếm không được để trống") @Size(max = 100, message = "Từ khóa tìm kiếm không được vượt quá 100 ký tự") String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        PagedResponse<UserSearchResponse> result = userSearchService.searchUsers(query.trim(), currentUserId, page, size);
        return ResponseEntity.ok(ApiResponse.success(result));
    }
}
