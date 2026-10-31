package com.facebookmini.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

public record BatchUserRequest(
        @NotEmpty(message = "Danh sách userIds không được để trống")
        @Size(max = 100, message = "Chỉ được phép truy vấn tối đa 100 người dùng cùng lúc")
        List<@NotBlank(message = "UserId không được để trống") String> userIds
) {}
