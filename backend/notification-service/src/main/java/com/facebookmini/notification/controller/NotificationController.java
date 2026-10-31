package com.facebookmini.notification.controller;

import com.facebookmini.common.annotation.CurrentUserId;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.notification.dto.NotificationResponse;
import com.facebookmini.notification.dto.UnreadCountResponse;
import com.facebookmini.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;

    @GetMapping
    public ResponseEntity<ApiResponse<PagedResponse<NotificationResponse>>> getNotifications(
            @CurrentUserId String currentUserId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        PagedResponse<NotificationResponse> response = notificationService.getUserNotifications(currentUserId, page, size);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/unread-count")
    public ResponseEntity<ApiResponse<UnreadCountResponse>> getUnreadCount(
            @CurrentUserId String currentUserId
    ) {
        UnreadCountResponse response = notificationService.getUnreadCount(currentUserId);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PutMapping("/{id}/read")
    public ResponseEntity<ApiResponse<Void>> markAsRead(
            @PathVariable String id,
            @CurrentUserId String currentUserId
    ) {
        notificationService.markAsRead(id, currentUserId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @PutMapping("/read-all")
    public ResponseEntity<ApiResponse<Void>> markAllAsRead(
            @CurrentUserId String currentUserId
    ) {
        notificationService.markAllAsRead(currentUserId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteNotification(
            @PathVariable String id,
            @CurrentUserId String currentUserId
    ) {
        notificationService.deleteNotification(id, currentUserId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @DeleteMapping
    public ResponseEntity<ApiResponse<Void>> clearAllNotifications(
            @CurrentUserId String currentUserId
    ) {
        notificationService.clearAllNotifications(currentUserId);
        return ResponseEntity.ok(ApiResponse.success());
    }
}
