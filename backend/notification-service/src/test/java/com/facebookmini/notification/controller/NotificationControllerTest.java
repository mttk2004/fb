package com.facebookmini.notification.controller;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.resolver.CurrentUserIdArgumentResolver;
import com.facebookmini.notification.service.NotificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class NotificationControllerTest {

    @Mock
    private NotificationService notificationService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        NotificationController controller = new NotificationController(notificationService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setCustomArgumentResolvers(new CurrentUserIdArgumentResolver())
                .build();
    }

    @Test
    @DisplayName("DELETE /api/v1/notifications/{id} should delete single notification")
    void testDeleteNotification() throws Exception {
        mockMvc.perform(delete("/api/v1/notifications/{id}", "notif-123")
                        .header(SecurityConstants.USER_ID_HEADER, "user-123"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));

        verify(notificationService).deleteNotification("notif-123", "user-123");
    }

    @Test
    @DisplayName("DELETE /api/v1/notifications should clear all notifications for current user")
    void testClearAllNotifications() throws Exception {
        mockMvc.perform(delete("/api/v1/notifications")
                        .header(SecurityConstants.USER_ID_HEADER, "user-123"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));

        verify(notificationService).clearAllNotifications("user-123");
    }
}
