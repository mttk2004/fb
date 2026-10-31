package com.facebookmini.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateAvatarRequest(
        @NotBlank(message = "Đường dẫn ảnh đại diện không được để trống")
        @Size(max = 1000, message = "Đường dẫn ảnh đại diện không hợp lệ")
        String avatarUrl
) {}
