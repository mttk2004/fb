package com.orbi.media.dto;

public record PresignedUrlResponse(
        String uploadUrl,
        String fileUrl,
        String fileName
) {}
