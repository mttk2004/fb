package com.facebookmini.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateCoverRequest(
        @NotBlank(message = "Đường dẫn ảnh bìa không được để trống")
        @Size(max = 1000, message = "Đường dẫn ảnh bìa không hợp lệ")
        String coverUrl
) {}
