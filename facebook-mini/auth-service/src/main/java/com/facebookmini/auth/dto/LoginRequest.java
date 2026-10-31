package com.facebookmini.auth.dto;


import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
    @NotBlank(message = "Tên đăng nhập hoặc email không được để trống")
    @Size(max = 255, message = "Tên đăng nhập hoặc email không hợp lệ")
    String username,

    @NotBlank(message = "Mật khẩu không được để trống")
    @Size(max = 72, message = "Mật khẩu không hợp lệ")
    String password
) {}
