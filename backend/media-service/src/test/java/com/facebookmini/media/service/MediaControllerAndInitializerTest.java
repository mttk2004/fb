package com.facebookmini.media.service;

import com.facebookmini.common.constant.SecurityConstants;
import com.facebookmini.common.resolver.CurrentUserIdArgumentResolver;
import com.facebookmini.media.config.MinioBucketInitializer;
import com.facebookmini.media.controller.MediaController;
import com.facebookmini.media.dto.MediaUploadResponse;
import com.facebookmini.media.dto.PresignedUrlRequest;
import com.facebookmini.media.dto.PresignedUrlResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.CreateBucketRequest;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;
import software.amazon.awssdk.services.s3.model.PutBucketPolicyRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class MediaControllerAndInitializerTest {

    @Mock
    private MediaService mediaService;
    @Mock
    private S3Client s3Client;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @DisplayName("MediaController routes /presigned-url, /upload, and /upload-multiple with X-User-Id")
    void mediaController_delegatesAllEndpoints() throws Exception {
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new MediaController(mediaService))
                .setCustomArgumentResolvers(new CurrentUserIdArgumentResolver())
                .build();

        PresignedUrlRequest req = new PresignedUrlRequest("photo.png", "image/png");
        when(mediaService.generatePresignedUrl(eq(req), eq("u-1")))
                .thenReturn(new PresignedUrlResponse("http://upload", "http://file/a.png", "a.png"));

        mockMvc.perform(post("/api/v1/media/presigned-url")
                        .header(SecurityConstants.USER_ID_HEADER, "u-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fileName").value("a.png"));

        MockMultipartFile file = new MockMultipartFile("file", "a.jpg", "image/jpeg", new byte[]{1, 2, 3, 4});
        when(mediaService.uploadFile(any(), eq("u-1")))
                .thenReturn(new MediaUploadResponse("http://file/a.jpg", "a.jpg", 4L, "image/jpeg"));

        mockMvc.perform(multipart("/api/v1/media/upload")
                        .file(file)
                        .header(SecurityConstants.USER_ID_HEADER, "u-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.url").value("http://file/a.jpg"));

        MockMultipartFile multi = new MockMultipartFile("files", "b.jpg", "image/jpeg", new byte[]{1, 2, 3, 4});
        when(mediaService.uploadMultipleFiles(any(), eq("u-1")))
                .thenReturn(List.of(new MediaUploadResponse("http://file/b.jpg", "b.jpg", 4L, "image/jpeg")));

        mockMvc.perform(multipart("/api/v1/media/upload-multiple")
                        .file(multi)
                        .header(SecurityConstants.USER_ID_HEADER, "u-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].url").value("http://file/b.jpg"));
    }

    @Test
    @DisplayName("MinioBucketInitializer skips bucket creation when bucket already exists")
    void initializer_existingBucketDoesNotRecreate() {
        MinioBucketInitializer init = new MinioBucketInitializer(s3Client);
        ReflectionTestUtils.setField(init, "bucketName", "orbi-media");

        init.run(new DefaultApplicationArguments());

        verify(s3Client).headBucket(any(HeadBucketRequest.class));
        verify(s3Client, never()).createBucket(any(CreateBucketRequest.class));
        verify(s3Client, never()).putBucketPolicy(any(PutBucketPolicyRequest.class));
    }

    @Test
    @DisplayName("MinioBucketInitializer creates missing bucket and attaches read-only public s3:GetObject policy")
    void initializer_createsBucketAndSetsReadOnlyPolicy() {
        MinioBucketInitializer init = new MinioBucketInitializer(s3Client);
        ReflectionTestUtils.setField(init, "bucketName", "orbi-media");
        when(s3Client.headBucket(any(HeadBucketRequest.class)))
                .thenThrow(S3Exception.builder().statusCode(404).message("NoSuchBucket").build());

        init.run(new DefaultApplicationArguments());

        verify(s3Client).createBucket(any(CreateBucketRequest.class));
        ArgumentCaptor<PutBucketPolicyRequest> captor = ArgumentCaptor.forClass(PutBucketPolicyRequest.class);
        verify(s3Client).putBucketPolicy(captor.capture());
        assertThat(captor.getValue().policy())
                .contains("\"s3:GetObject\"")
                .contains("arn:aws:s3:::orbi-media/*")
                .doesNotContain("s3:PutObject")
                .doesNotContain("s3:DeleteObject");
    }

    @Test
    @DisplayName("MinioBucketInitializer exits promptly and preserves interrupt flag when interrupted during retry")
    void initializer_stopsOnInterrupt() {
        MinioBucketInitializer init = new MinioBucketInitializer(s3Client);
        ReflectionTestUtils.setField(init, "bucketName", "orbi-media");
        when(s3Client.headBucket(any(HeadBucketRequest.class)))
                .thenThrow(new RuntimeException("MinIO offline"));

        Thread.currentThread().interrupt();
        try {
            init.run(new DefaultApplicationArguments());
            assertThat(Thread.currentThread().isInterrupted()).isTrue();
        } finally {
            Thread.interrupted(); // clear interrupt flag for test runner
        }
        verify(s3Client, times(1)).headBucket(any(HeadBucketRequest.class));
    }
}
