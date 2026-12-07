package com.facebookmini.auth.controller;

import com.facebookmini.auth.dto.*;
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
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AuthControllerPolicyTest {

    @Mock
    private AuthService authService;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new AuthController(authService))
                .setCustomArgumentResolvers(new CurrentUserIdArgumentResolver())
                .build();
    }

    @Test
    @DisplayName("POST /register returns 201 Created and delegates to AuthService")
    void register_returns201() throws Exception {
        RegisterRequest req = new RegisterRequest("alice_dev", "alice@example.com", "Password123", "Alice Nguyen");

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value(201));

        verify(authService).register(eq(req));
    }

    @Test
    @DisplayName("POST /verify-email and /resend-verification delegate properly")
    void verifyAndResendEmail_return200() throws Exception {
        VerifyEmailRequest verifyReq = new VerifyEmailRequest("alice@example.com", "123456");
        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(verifyReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));
        verify(authService).verifyEmail(eq(verifyReq));

        ResendVerificationRequest resendReq = new ResendVerificationRequest("alice@example.com");
        mockMvc.perform(post("/api/v1/auth/resend-verification")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(resendReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));
        verify(authService).resendVerification(eq(resendReq));
    }

    @Test
    @DisplayName("POST /login and /refresh return token payload")
    void loginAndRefresh_returnTokens() throws Exception {
        LoginRequest loginReq = new LoginRequest("alice_dev", "Password123");
        when(authService.login(eq(loginReq))).thenReturn(AuthResponse.of("acc-1", "ref-1", 900L));

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(loginReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").value("acc-1"));

        RefreshTokenRequest refReq = new RefreshTokenRequest("ref-1");
        when(authService.refreshToken(eq(refReq))).thenReturn(AuthResponse.of("acc-2", "ref-2", 900L));

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(refReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").value("acc-2"));
    }

    @Test
    @DisplayName("GET /password/info, POST /forgot-password, POST /reset-password delegate properly")
    void passwordEndpoints_delegateProperly() throws Exception {
        when(authService.getSecurityInfo("usr-1"))
                .thenReturn(new AuthSecurityInfoResponse("LOCAL", true, "alice@example.com"));

        mockMvc.perform(get("/api/v1/auth/password/info")
                        .header(SecurityConstants.USER_ID_HEADER, "usr-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.authProvider").value("LOCAL"))
                .andExpect(jsonPath("$.data.hasPassword").value(true));

        ForgotPasswordRequest forgotReq = new ForgotPasswordRequest("alice@example.com");
        mockMvc.perform(post("/api/v1/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(forgotReq)))
                .andExpect(status().isOk());
        verify(authService).forgotPassword(eq(forgotReq));

        ResetPasswordRequest resetReq = new ResetPasswordRequest("alice@example.com", "123456", "NewPass123");
        mockMvc.perform(post("/api/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(resetReq)))
                .andExpect(status().isOk());
        verify(authService).resetPassword(eq(resetReq));
    }

    @Test
    @DisplayName("PUT /internal/users/{userId}/status passes path & active query param to service")
    void updateUserStatusInternal_delegatesToService() throws Exception {
        mockMvc.perform(put("/api/v1/auth/internal/users/usr-99/status")
                        .param("active", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));

        verify(authService).updateUserStatusInternal("usr-99", false);
    }
}
