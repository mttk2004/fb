package com.facebookmini.media.dto;

public record PresignedUrlResponse(
        String uploadUrl,
        String fileUrl,
        String fileName
) {}
