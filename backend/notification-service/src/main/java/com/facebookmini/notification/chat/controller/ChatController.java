package com.facebookmini.notification.chat.controller;

import com.facebookmini.common.annotation.CurrentUserId;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.dto.PagedResponse;
import com.facebookmini.notification.chat.dto.ChatMessageResponse;
import com.facebookmini.notification.chat.dto.ConversationSummaryResponse;
import com.facebookmini.notification.chat.dto.SendMessageRequest;
import com.facebookmini.notification.chat.service.ChatService;
import com.facebookmini.notification.dto.UnreadCountResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/chats")
@RequiredArgsConstructor
public class ChatController {

    private final ChatService chatService;

    @PostMapping("/messages")
    public ResponseEntity<ApiResponse<ChatMessageResponse>> sendMessage(
            @CurrentUserId String currentUserId,
            @Valid @RequestBody SendMessageRequest request
    ) {
        ChatMessageResponse response = chatService.sendMessage(currentUserId, request);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/conversations")
    public ResponseEntity<ApiResponse<List<ConversationSummaryResponse>>> getRecentConversations(
            @CurrentUserId String currentUserId
    ) {
        List<ConversationSummaryResponse> conversations = chatService.getRecentConversations(currentUserId);
        return ResponseEntity.ok(ApiResponse.success(conversations));
    }

    @GetMapping("/conversations/{otherUserId}/messages")
    public ResponseEntity<ApiResponse<PagedResponse<ChatMessageResponse>>> getMessages(
            @CurrentUserId String currentUserId,
            @PathVariable String otherUserId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        PagedResponse<ChatMessageResponse> messages = chatService
                .getConversationMessages(currentUserId, otherUserId, page, size);
        return ResponseEntity.ok(ApiResponse.success(messages));
    }

    @PutMapping("/conversations/{otherUserId}/read")
    public ResponseEntity<ApiResponse<Void>> markAsRead(
            @CurrentUserId String currentUserId,
            @PathVariable String otherUserId
    ) {
        chatService.markConversationAsRead(currentUserId, otherUserId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @DeleteMapping("/conversations/{otherUserId}")
    public ResponseEntity<ApiResponse<Void>> deleteConversation(
            @CurrentUserId String currentUserId,
            @PathVariable String otherUserId
    ) {
        chatService.deleteConversation(currentUserId, otherUserId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    @GetMapping("/unread-count")
    public ResponseEntity<ApiResponse<UnreadCountResponse>> getUnreadCount(
            @CurrentUserId String currentUserId
    ) {
        long count = chatService.getUnreadCount(currentUserId);
        return ResponseEntity.ok(ApiResponse.success(new UnreadCountResponse(count)));
    }
}
