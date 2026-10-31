package com.facebookmini.media.controller;

import com.facebookmini.common.annotation.CurrentUserId;
import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.media.dto.MediaUploadResponse;
import com.facebookmini.media.dto.PresignedUrlRequest;
import com.facebookmini.media.dto.PresignedUrlResponse;
import com.facebookmini.media.service.MediaService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/v1/media")
@RequiredArgsConstructor
public class MediaController {

    private final MediaService mediaService;

    @PostMapping("/presigned-url")
    public ResponseEntity<ApiResponse<PresignedUrlResponse>> generatePresignedUrl(
            @CurrentUserId String currentUserId,
            @Valid @RequestBody PresignedUrlRequest request
    ) {
        PresignedUrlResponse response = mediaService.generatePresignedUrl(request, currentUserId);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping("/upload")
    public ResponseEntity<ApiResponse<MediaUploadResponse>> uploadFile(
            @CurrentUserId String currentUserId,
            @RequestParam("file") MultipartFile file
    ) {
        MediaUploadResponse response = mediaService.uploadFile(file, currentUserId);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping("/upload-multiple")
    public ResponseEntity<ApiResponse<List<MediaUploadResponse>>> uploadMultipleFiles(
            @CurrentUserId String currentUserId,
            @RequestParam("files") List<MultipartFile> files
    ) {
        List<MediaUploadResponse> responses = mediaService.uploadMultipleFiles(files, currentUserId);
        return ResponseEntity.ok(ApiResponse.success(responses));
    }
}
