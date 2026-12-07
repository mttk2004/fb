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
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MediaServiceSecurityPolicyTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0, 0, 0};
    private static final byte[] PNG = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0};
    private static final byte[] GIF = {0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0};
    private static final byte[] WEBP = {0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0};
    private static final byte[] MP4_FTYP = {0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6F, 0x6D};
    private static final byte[] MOV_MOOV = {0, 0, 0, 0x14, 0x6D, 0x6F, 0x6F, 0x76, 0, 0, 0, 0};
    private static final byte[] MOV_WIDE = {0, 0, 0, 0x08, 0x77, 0x69, 0x64, 0x65, 0, 0, 0, 0};
    private static final byte[] MOV_MDAT = {0, 0, 0, 0x08, 0x6D, 0x64, 0x61, 0x74, 0, 0, 0, 0};

    @Mock
    private S3Client s3Client;
    @Mock
    private S3Presigner s3Presigner;

    private MediaService mediaService;

    @BeforeEach
    void setUp() {
        mediaService = new MediaService(s3Client, s3Presigner);
        ReflectionTestUtils.setField(mediaService, "bucketName", "orbi-media");
        ReflectionTestUtils.setField(mediaService, "publicUrl", "http://localhost:9000/");
    }

    @Test
    @DisplayName("Valid uploads succeed for JPEG, PNG, GIF, WEBP, MP4(ftyp), and MOV(ftyp/moov/wide/mdat) and trim trailing slash")
    void uploadFile_acceptsAllSupportedFormatsWithMatchingMagicBytes() {
        List<MockMultipartFile> validFiles = List.of(
                new MockMultipartFile("file", "PHOTO.JPEG", "IMAGE/JPEG", JPEG),
                new MockMultipartFile("file", "pic.png", "image/png", PNG),
                new MockMultipartFile("file", "anim.gif", "image/gif", GIF),
                new MockMultipartFile("file", "modern.webp", "image/webp", WEBP),
                new MockMultipartFile("file", "clip.mp4", "video/mp4", MP4_FTYP),
                new MockMultipartFile("file", "reel1.mov", "video/quicktime", MP4_FTYP),
                new MockMultipartFile("file", "reel2.mov", "video/quicktime", MOV_MOOV),
                new MockMultipartFile("file", "reel3.mov", "video/quicktime", MOV_WIDE),
                new MockMultipartFile("file", "reel4.mov", "video/quicktime", MOV_MDAT)
        );

        for (MockMultipartFile file : validFiles) {
            MediaUploadResponse res = mediaService.uploadFile(file, "u-1");
            assertThat(res.url()).startsWith("http://localhost:9000/orbi-media/");
            assertThat(res.url()).doesNotContain("9000//orbi-media");
        }
        verify(s3Client, times(validFiles.size())).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    @DisplayName("uploadFile rejects null file, oversized file (>50MB), null MIME, and files without extension")
    void uploadFile_rejectsNullOversizedAndInvalidMetadata() {
        assertThatThrownBy(() -> mediaService.uploadFile(null, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FILE_EMPTY);

        MultipartFile oversized = mock(MultipartFile.class);
        when(oversized.isEmpty()).thenReturn(false);
        when(oversized.getSize()).thenReturn(50L * 1024 * 1024 + 1);
        assertThatThrownBy(() -> mediaService.uploadFile(oversized, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FILE_TOO_LARGE);

        MockMultipartFile nullMime = new MockMultipartFile("file", "a.jpg", null, JPEG);
        assertThatThrownBy(() -> mediaService.uploadFile(nullMime, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);

        MockMultipartFile noExt = new MockMultipartFile("file", "avatar", "image/jpeg", JPEG);
        assertThatThrownBy(() -> mediaService.uploadFile(noExt, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);

        MockMultipartFile svgFile = new MockMultipartFile("file", "xss.svg", "image/svg+xml", "<svg/>".getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> mediaService.uploadFile(svgFile, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);

        verifyNoInteractions(s3Client);
    }

    @Test
    @DisplayName("uploadFile rejects truncated headers and malformed near-match magic bytes")
    void uploadFile_rejectsTruncatedAndCorruptedMagicBytes() {
        List<MockMultipartFile> badFiles = List.of(
                new MockMultipartFile("file", "tiny.jpg", "image/jpeg", new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF}),
                new MockMultipartFile("file", "bad.jpg", "image/jpeg", new byte[]{(byte) 0xFF, (byte) 0xD8, 0x00, 0x00}),
                new MockMultipartFile("file", "short.png", "image/png", new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D}),
                new MockMultipartFile("file", "bad.png", "image/png", new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x00}),
                new MockMultipartFile("file", "bad.gif", "image/gif", new byte[]{0x47, 0x49, 0x46, 0x37, 0, 0}),
                new MockMultipartFile("file", "short.webp", "image/webp", new byte[]{0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0}),
                new MockMultipartFile("file", "wav.webp", "image/webp", new byte[]{0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45}),
                new MockMultipartFile("file", "short.mp4", "video/mp4", new byte[]{0, 0, 0, 0x18, 0x66, 0x74}),
                new MockMultipartFile("file", "bad.mp4", "video/mp4", new byte[]{0, 0, 0, 0x18, 0x66, 0x72, 0x65, 0x65}),
                new MockMultipartFile("file", "bad.mov", "video/quicktime", new byte[]{0, 0, 0, 0x08, 0x6D, 0x6F, 0x6F, 0x66}),
                new MockMultipartFile("file", "xss.jpg", "image/jpeg", "<script>alert(1)</script>".getBytes(StandardCharsets.UTF_8))
        );

        for (MockMultipartFile bad : badFiles) {
            assertThatThrownBy(() -> mediaService.uploadFile(bad, "u-1"))
                    .as("Expected INVALID_FILE_TYPE for " + bad.getOriginalFilename())
                    .isInstanceOf(BusinessException.class)
                    .extracting(e -> ((BusinessException) e).getErrorCode())
                    .isEqualTo(ErrorCode.INVALID_FILE_TYPE);
        }
        verifyNoInteractions(s3Client);
    }

    @Test
    @DisplayName("P2: uploadFile rejects cross-type MIME/magic-byte spoofing (e.g. GIF bytes disguised as video/mp4 or JPEG as PNG)")
    void uploadFile_rejectsCrossTypeMagicByteSpoofing() {
        MockMultipartFile gifAsMp4 = new MockMultipartFile("file", "fake.mp4", "video/mp4", GIF);
        assertThatThrownBy(() -> mediaService.uploadFile(gifAsMp4, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);

        MockMultipartFile jpegAsPng = new MockMultipartFile("file", "fake.png", "image/png", JPEG);
        assertThatThrownBy(() -> mediaService.uploadFile(jpegAsPng, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);

        MockMultipartFile pngAsJpg = new MockMultipartFile("file", "fake.jpg", "image/jpeg", PNG);
        assertThatThrownBy(() -> mediaService.uploadFile(pngAsJpg, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);

        MockMultipartFile movMoovAsMp4 = new MockMultipartFile("file", "fake.mp4", "video/mp4", MOV_MOOV);
        assertThatThrownBy(() -> mediaService.uploadFile(movMoovAsMp4, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);

        verifyNoInteractions(s3Client);
    }

    @ParameterizedTest
    @CsvSource({
            "photo.png, image/jpeg",
            "photo.jpg, image/png",
            "clip.mp4, image/gif",
            "anim.gif, video/quicktime"
    })
    @DisplayName("P2: MIME type and extension mismatch is rejected on both uploadFile and generatePresignedUrl")
    void rejectsMimeAndExtensionMismatch(String fileName, String contentType) {
        MockMultipartFile mismatched = new MockMultipartFile("file", fileName, contentType, JPEG);
        assertThatThrownBy(() -> mediaService.uploadFile(mismatched, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);

        assertThatThrownBy(() -> mediaService.generatePresignedUrl(new PresignedUrlRequest(fileName, contentType), "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);

        verifyNoInteractions(s3Client, s3Presigner);
    }

    @Test
    @DisplayName("uploadMultipleFiles rejects null/empty batch, fails fast before uploading any file on invalid item, succeeds on valid batch")
    void uploadMultipleFiles_failFastAndSuccess() {
        assertThatThrownBy(() -> mediaService.uploadMultipleFiles(null, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FILE_EMPTY);
        assertThatThrownBy(() -> mediaService.uploadMultipleFiles(List.of(), "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.FILE_EMPTY);

        MockMultipartFile good = new MockMultipartFile("files", "ok.jpg", "image/jpeg", JPEG);
        MockMultipartFile bad = new MockMultipartFile("files", "bad.jpg", "image/jpeg", "evil".getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> mediaService.uploadMultipleFiles(List.of(good, bad), "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));

        MockMultipartFile good2 = new MockMultipartFile("files", "ok2.png", "image/png", PNG);
        List<MediaUploadResponse> uploaded = mediaService.uploadMultipleFiles(List.of(good, good2), "u-1");
        assertThat(uploaded).hasSize(2);
        verify(s3Client, times(2)).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    @DisplayName("uploadFile wraps IOException from magic-byte read or S3 stream into UNCATEGORIZED_EXCEPTION")
    void uploadFile_wrapsIoExceptions() throws Exception {
        MultipartFile brokenHeader = mock(MultipartFile.class);
        when(brokenHeader.isEmpty()).thenReturn(false);
        when(brokenHeader.getSize()).thenReturn(16L);
        when(brokenHeader.getContentType()).thenReturn("image/jpeg");
        when(brokenHeader.getOriginalFilename()).thenReturn("a.jpg");
        when(brokenHeader.getInputStream()).thenThrow(new IOException("read err"));

        assertThatThrownBy(() -> mediaService.uploadFile(brokenHeader, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.UNCATEGORIZED_EXCEPTION);

        MultipartFile brokenUpload = mock(MultipartFile.class);
        when(brokenUpload.isEmpty()).thenReturn(false);
        when(brokenUpload.getSize()).thenReturn((long) JPEG.length);
        when(brokenUpload.getContentType()).thenReturn("image/jpeg");
        when(brokenUpload.getOriginalFilename()).thenReturn("a.jpg");
        when(brokenUpload.getInputStream())
                .thenReturn(new ByteArrayInputStream(JPEG))
                .thenThrow(new IOException("stream err"));

        assertThatThrownBy(() -> mediaService.uploadFile(brokenUpload, "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.UNCATEGORIZED_EXCEPTION);
    }

    @Test
    @DisplayName("generatePresignedUrl handles null MIME, bad extension, trailing slash, and wraps presigner exceptions")
    void generatePresignedUrl_edgeCases() throws Exception {
        assertThatThrownBy(() -> mediaService.generatePresignedUrl(new PresignedUrlRequest("a.jpg", null), "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);

        assertThatThrownBy(() -> mediaService.generatePresignedUrl(new PresignedUrlRequest("noext", "image/jpeg"), "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_FILE_TYPE);

        PresignedPutObjectRequest presigned = mock(PresignedPutObjectRequest.class);
        when(presigned.url()).thenReturn(URI.create("http://minio:9000/signed").toURL());
        when(s3Presigner.presignPutObject(any(PutObjectPresignRequest.class))).thenReturn(presigned);
        PresignedUrlResponse ok = mediaService.generatePresignedUrl(new PresignedUrlRequest("VID.MP4", "VIDEO/MP4"), "u-1");
        assertThat(ok.fileUrl()).startsWith("http://localhost:9000/orbi-media/").endsWith(".mp4");

        when(s3Presigner.presignPutObject(any(PutObjectPresignRequest.class))).thenThrow(new RuntimeException("S3 down"));
        assertThatThrownBy(() -> mediaService.generatePresignedUrl(new PresignedUrlRequest("a.png", "image/png"), "u-1"))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.PRESIGNED_URL_FAILED);
    }
}
