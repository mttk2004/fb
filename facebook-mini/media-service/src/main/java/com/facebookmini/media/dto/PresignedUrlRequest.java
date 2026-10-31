package com.facebookmini.media.dto;

import jakarta.validation.constraints.NotBlank;

public record PresignedUrlRequest(
        @NotBlank(message = "Tên tệp không được để trống")
        String fileName,
        @NotBlank(message = "Định dạng tệp không được để trống")
        String contentType
) {}
