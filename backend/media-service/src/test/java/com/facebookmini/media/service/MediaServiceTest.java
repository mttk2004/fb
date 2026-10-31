package com.facebookmini.media.service;

import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.media.dto.MediaUploadResponse;
import com.facebookmini.media.dto.PresignedUrlRequest;
import com.facebookmini.media.dto.PresignedUrlResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

import java.net.URI;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MediaServiceTest {

    @Mock
    private S3Client s3Client;
    @Mock
    private S3Presigner s3Presigner;
    @Mock
    private PresignedPutObjectRequest presignedPutObjectRequest;

    private MediaService mediaService;

    // JPEG header: FF D8 FF
    private static final byte[] VALID_JPEG_BYTES = new byte[]{
            (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0,
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
    };

    // PNG header: 89 50 4E 47 0D 0A 1A 0A
    private static final byte[] VALID_PNG_BYTES = new byte[]{
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
            0, 0, 0, 0, 0, 0, 0, 0
    };

    @BeforeEach
    void setUp() {
        mediaService = new MediaService(s3Client, s3Presigner);
        ReflectionTestUtils.setField(mediaService, "bucketName", "test-bucket");
        ReflectionTestUtils.setField(mediaService, "publicUrl", "http://localhost:9000");
    }

    @Test
    @DisplayName("uploadFile() should successfully upload valid JPEG image")
    void testUploadFile_validJpeg() {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "avatar.jpg",
                "image/jpeg",
                VALID_JPEG_BYTES
        );

        when(s3Client.putObject(any(PutObjectRequest.class), any(RequestBody.class))).thenReturn(null);

        MediaUploadResponse response = mediaService.uploadFile(file, "usr-1");

        assertNotNull(response);
        assertTrue(response.url().contains("test-bucket"));
        assertTrue(response.fileName().endsWith(".jpg"));
        assertEquals("image/jpeg", response.contentType());
        verify(s3Client, times(1)).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    @DisplayName("uploadFile() should throw FILE_EMPTY when file has no content")
    void testUploadFile_emptyFile() {
        MockMultipartFile file = new MockMultipartFile("file", "empty.png", "image/png", new byte[0]);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> mediaService.uploadFile(file, "usr-1"));

        assertEquals(ErrorCode.FILE_EMPTY, ex.getErrorCode());
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    @DisplayName("uploadFile() should throw INVALID_FILE_TYPE for prohibited extension (.exe)")
    void testUploadFile_prohibitedExtension() {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "malicious.exe",
                "image/jpeg",
                VALID_JPEG_BYTES
        );

        BusinessException ex = assertThrows(BusinessException.class,
                () -> mediaService.uploadFile(file, "usr-1"));

        assertEquals(ErrorCode.INVALID_FILE_TYPE, ex.getErrorCode());
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    @DisplayName("uploadFile() should throw INVALID_FILE_TYPE when binary magic bytes do not match")
    void testUploadFile_invalidMagicBytes() {
        byte[] fakeBytes = "not-a-real-image-header".getBytes();
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "fake.jpg",
                "image/jpeg",
                fakeBytes
        );

        BusinessException ex = assertThrows(BusinessException.class,
                () -> mediaService.uploadFile(file, "usr-1"));

        assertEquals(ErrorCode.INVALID_FILE_TYPE, ex.getErrorCode());
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    @DisplayName("generatePresignedUrl() should return valid presigned URL for allowed image type")
    void testGeneratePresignedUrl_success() throws Exception {
        PresignedUrlRequest request = new PresignedUrlRequest("photo.png", "image/png");

        when(presignedPutObjectRequest.url()).thenReturn(URI.create("http://minio/test-bucket/presigned-url").toURL());
        when(s3Presigner.presignPutObject(any(PutObjectPresignRequest.class))).thenReturn(presignedPutObjectRequest);

        PresignedUrlResponse response = mediaService.generatePresignedUrl(request, "usr-1");

        assertNotNull(response);
        assertEquals("http://minio/test-bucket/presigned-url", response.uploadUrl());
        assertTrue(response.fileUrl().contains("test-bucket"));
        assertTrue(response.fileName().endsWith(".png"));
    }

    @Test
    @DisplayName("generatePresignedUrl() should throw INVALID_FILE_TYPE for unsupported mime type")
    void testGeneratePresignedUrl_unsupportedMimeType() {
        PresignedUrlRequest request = new PresignedUrlRequest("script.sh", "application/x-sh");

        BusinessException ex = assertThrows(BusinessException.class,
                () -> mediaService.generatePresignedUrl(request, "usr-1"));

        assertEquals(ErrorCode.INVALID_FILE_TYPE, ex.getErrorCode());
        verify(s3Presigner, never()).presignPutObject(any(PutObjectPresignRequest.class));
    }

    @Test
    @DisplayName("uploadMultipleFiles() should throw TOO_MANY_FILES when batch exceeds limit")
    void testUploadMultipleFiles_exceedsBatchLimit() {
        MockMultipartFile validFile = new MockMultipartFile("file", "img.jpg", "image/jpeg", VALID_JPEG_BYTES);
        List<org.springframework.web.multipart.MultipartFile> files = List.of(
                validFile, validFile, validFile, validFile, validFile,
                validFile, validFile, validFile, validFile, validFile,
                validFile // 11 files > 10 max
        );

        BusinessException ex = assertThrows(BusinessException.class,
                () -> mediaService.uploadMultipleFiles(files, "usr-1"));

        assertEquals(ErrorCode.TOO_MANY_FILES, ex.getErrorCode());
    }
}
