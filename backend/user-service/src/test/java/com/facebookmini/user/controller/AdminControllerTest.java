package com.facebookmini.user.controller;

import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.user.dto.AdminPaymentOrderResponse;
import com.facebookmini.user.dto.AdminStatsResponse;
import com.facebookmini.user.dto.SendWarningRequest;
import com.facebookmini.user.dto.UserProfileResponse;
import com.facebookmini.user.service.AdminService;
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
class AdminControllerTest {

    @Mock
    private AdminService adminService;

    @InjectMocks
    private AdminController adminController;

    @Test
    @DisplayName("getStats should delegate to adminService.getStats")
    void getStats_success() {
        AdminStatsResponse stats = new AdminStatsResponse(100L, 500L, 20L, 1000000L);
        when(adminService.getStats()).thenReturn(stats);

        ResponseEntity<ApiResponse<AdminStatsResponse>> response = adminController.getStats();

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getData()).isEqualTo(stats);
        verify(adminService).getStats();
    }

    @Test
    @DisplayName("getUsers should delegate to adminService.getUsers with page and size")
    void getUsers_success() {
        PagedResponse<UserProfileResponse> pagedResponse = new PagedResponse<>(List.of(), 0, 10, 0, 0, true);
        when(adminService.getUsers(0, 10)).thenReturn(pagedResponse);

        ResponseEntity<ApiResponse<PagedResponse<UserProfileResponse>>> response = adminController.getUsers(0, 10);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getData()).isEqualTo(pagedResponse);
        verify(adminService).getUsers(0, 10);
    }

    @Test
    @DisplayName("updateUserStatus should delegate to adminService.updateUserStatus")
    void updateUserStatus_success() {
        ResponseEntity<ApiResponse<Void>> response = adminController.updateUserStatus("user-1", false);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        verify(adminService).updateUserStatus("user-1", false);
    }

    @Test
    @DisplayName("getPayments should delegate to adminService.getPayments")
    void getPayments_success() {
        PagedResponse<AdminPaymentOrderResponse> pagedResponse = new PagedResponse<>(List.of(), 0, 10, 0, 0, true);
        when(adminService.getPayments(0, 10)).thenReturn(pagedResponse);

        ResponseEntity<ApiResponse<PagedResponse<AdminPaymentOrderResponse>>> response = adminController.getPayments(0, 10);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getData()).isEqualTo(pagedResponse);
        verify(adminService).getPayments(0, 10);
    }

    @Test
    @DisplayName("warnUser should delegate to adminService.warnUser")
    void warnUser_success() {
        SendWarningRequest request = new SendWarningRequest("Spamming comments");

        ResponseEntity<ApiResponse<Void>> response = adminController.warnUser("user-1", request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        verify(adminService).warnUser("user-1", request);
    }
}
