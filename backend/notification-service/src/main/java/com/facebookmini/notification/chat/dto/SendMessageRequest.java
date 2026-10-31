package com.facebookmini.notification.chat.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SendMessageRequest(
        @NotBlank(message = "ID người nhận không được để trống")
        String recipientId,

        @NotBlank(message = "Nội dung tin nhắn không được để trống")
        @Size(max = 5000, message = "Nội dung tin nhắn không được vượt quá 5000 ký tự")
        String content
) {}
