package com.facebookmini.auth.controller;

import com.facebookmini.auth.dto.AuthResponse;
import com.facebookmini.auth.dto.ChangePasswordRequest;
import com.facebookmini.auth.dto.GoogleLoginRequest;
import com.facebookmini.auth.dto.LogoutRequest;
import com.facebookmini.auth.service.AuthService;
import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.resolver.CurrentUserIdArgumentResolver;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AuthControllerTest {

    @Mock
    private AuthService authService;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        AuthController authController = new AuthController(authService);
        mockMvc = MockMvcBuilders.standaloneSetup(authController)
                .setCustomArgumentResolvers(new CurrentUserIdArgumentResolver())
                .build();
    }

    @Test
    @DisplayName("POST /api/v1/auth/logout without X-User-Id (expired access token) should succeed with HTTP 200")
    void testLogout_withoutUserIdHeader_success() throws Exception {
        LogoutRequest request = new LogoutRequest("some-refresh-token");

        mockMvc.perform(post("/api/v1/auth/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data").value("Đăng xuất thành công"));

        verify(authService).logout(isNull(), isNull(), eq(request));
    }

    @Test
    @DisplayName("POST /api/v1/auth/logout with X-User-Id header should succeed with HTTP 200")
    void testLogout_withUserIdHeader_success() throws Exception {
        LogoutRequest request = new LogoutRequest("some-refresh-token");

        mockMvc.perform(post("/api/v1/auth/logout")
                        .header(SecurityConstants.USER_ID_HEADER, "usr-123")
                        .header("Authorization", "Bearer valid-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data").value("Đăng xuất thành công"));

        verify(authService).logout(eq("usr-123"), eq("Bearer valid-token"), eq(request));
    }

    @Test
    @DisplayName("POST /api/v1/auth/logout without request body should succeed with HTTP 200")
    void testLogout_withoutRequestBody_success() throws Exception {
        mockMvc.perform(post("/api/v1/auth/logout")
                        .header(SecurityConstants.USER_ID_HEADER, "usr-123")
                        .header("Authorization", "Bearer valid-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data").value("Đăng xuất thành công"));

        verify(authService).logout(eq("usr-123"), eq("Bearer valid-token"), isNull());
    }

    @Test
    @DisplayName("PUT /api/v1/auth/password with Authorization header should pass authHeader to service")
    void testChangePassword_withAuthHeader_success() throws Exception {
        ChangePasswordRequest request = new ChangePasswordRequest("OldPass123", "NewPass123");

        mockMvc.perform(put("/api/v1/auth/password")
                        .header(SecurityConstants.USER_ID_HEADER, "usr-123")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer valid-access-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));

        verify(authService).changePassword(eq("usr-123"), eq("Bearer valid-access-token"), eq(request));
    }

    @Test
    @DisplayName("POST /api/v1/auth/google should authenticate and return tokens")
    void testGoogleLogin_success() throws Exception {
        GoogleLoginRequest request = new GoogleLoginRequest("google-id-token-xyz");
        AuthResponse response = AuthResponse.of("access-token-123", "refresh-token-456", 900L);

        org.mockito.Mockito.when(authService.loginWithGoogle(org.mockito.ArgumentMatchers.any(GoogleLoginRequest.class)))
                .thenReturn(response);

        mockMvc.perform(post("/api/v1/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data.accessToken").value("access-token-123"))
                .andExpect(jsonPath("$.data.refreshToken").value("refresh-token-456"))
                .andExpect(jsonPath("$.data.expiresIn").value(900));

        verify(authService).loginWithGoogle(eq(request));
    }
}
