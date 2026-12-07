package com.facebookmini.user.controller;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.resolver.CurrentUserIdArgumentResolver;
import com.facebookmini.user.dto.BatchUserRequest;
import com.facebookmini.user.dto.UpdateAvatarRequest;
import com.facebookmini.user.dto.UpdateCoverRequest;
import com.facebookmini.user.dto.UpdateProfileRequest;
import com.facebookmini.user.dto.UserProfileResponse;
import com.facebookmini.user.service.UserProfileService;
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

import java.time.Instant;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class UserControllerTest {

    @Mock
    private UserProfileService userProfileService;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new UserController(userProfileService))
                .setCustomArgumentResolvers(new CurrentUserIdArgumentResolver())
                .build();
    }

    private UserProfileResponse sample(String userId, String username) {
        return new UserProfileResponse("p-" + userId, userId, username, "First", "Last", "First Last",
                null, null, null, null, null, false, "ROLE_USER", true, Instant.now());
    }

    @Test
    @DisplayName("GET /api/v1/users/me returns caller's own profile")
    void getMyProfile_delegates() throws Exception {
        when(userProfileService.getProfile("u-1", "u-1")).thenReturn(sample("u-1", "alice"));

        mockMvc.perform(get("/api/v1/users/me").header(SecurityConstants.USER_ID_HEADER, "u-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value("alice"));
    }

    @Test
    @DisplayName("P2: POST /api/v1/users/batch forwards X-User-Id (or null for guest) for privacy/block filtering")
    void getBatchProfiles_forwardsCallerId() throws Exception {
        BatchUserRequest req = new BatchUserRequest(List.of("u-1", "u-2"));
        when(userProfileService.getBatchProfiles(List.of("u-1", "u-2"), "u-caller"))
                .thenReturn(List.of(sample("u-1", "alice")));

        mockMvc.perform(post("/api/v1/users/batch")
                        .header(SecurityConstants.USER_ID_HEADER, "u-caller")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].userId").value("u-1"));

        when(userProfileService.getBatchProfiles(List.of("u-1", "u-2"), null))
                .thenReturn(List.of(sample("u-1", "alice")));

        mockMvc.perform(post("/api/v1/users/batch")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk());
        verify(userProfileService).getBatchProfiles(eq(List.of("u-1", "u-2")), isNull());
    }

    @Test
    @DisplayName("GET /username/{username} and GET /{userId} forward optional X-User-Id")
    void getProfileEndpoints_forwardOptionalCaller() throws Exception {
        when(userProfileService.getProfileByUsername("alice", null)).thenReturn(sample("u-1", "alice"));
        mockMvc.perform(get("/api/v1/users/username/alice"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.userId").value("u-1"));

        when(userProfileService.getProfile("u-1", "u-2")).thenReturn(sample("u-1", "alice"));
        mockMvc.perform(get("/api/v1/users/u-1").header(SecurityConstants.USER_ID_HEADER, "u-2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value("alice"));
    }

    @Test
    @DisplayName("PUT /me, PATCH /me/avatar, PATCH /me/cover delegate properly")
    void updateEndpoints_delegate() throws Exception {
        UpdateProfileRequest profReq = new UpdateProfileRequest("Alice Nguyen", null, null, null, null, null, "FEMALE", "Hi");
        when(userProfileService.updateProfile(eq("u-1"), any(UpdateProfileRequest.class))).thenReturn(sample("u-1", "alice"));
        mockMvc.perform(put("/api/v1/users/me")
                        .header(SecurityConstants.USER_ID_HEADER, "u-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(profReq)))
                .andExpect(status().isOk());

        when(userProfileService.updateAvatar(eq("u-1"), eq(new UpdateAvatarRequest("https://cdn/av.png"))))
                .thenReturn(sample("u-1", "alice"));
        mockMvc.perform(patch("/api/v1/users/me/avatar")
                        .header(SecurityConstants.USER_ID_HEADER, "u-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateAvatarRequest("https://cdn/av.png"))))
                .andExpect(status().isOk());

        when(userProfileService.updateCover(eq("u-1"), eq(new UpdateCoverRequest("https://cdn/cv.png"))))
                .thenReturn(sample("u-1", "alice"));
        mockMvc.perform(patch("/api/v1/users/me/cover")
                        .header(SecurityConstants.USER_ID_HEADER, "u-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateCoverRequest("https://cdn/cv.png"))))
                .andExpect(status().isOk());
    }
}
