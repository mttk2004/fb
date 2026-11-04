package com.facebookmini.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SendWarningRequest(
        @NotBlank(message = "Nội dung cảnh báo không được để trống")
        @Size(max = 500, message = "Nội dung cảnh báo không được vượt quá 500 ký tự")
        String reason
) {
}
