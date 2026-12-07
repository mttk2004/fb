package com.facebookmini.media.service;

import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.media.dto.MediaUploadResponse;
import com.facebookmini.media.dto.PresignedUrlRequest;
import com.facebookmini.media.dto.PresignedUrlResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class MediaService {

    private static final int MAX_BATCH_FILE_COUNT = 10;
    private static final long MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
    private static final Duration PRESIGNED_URL_DURATION = Duration.ofMinutes(5);
    private static final Map<String, Set<String>> MIME_TO_EXTENSIONS = Map.of(
            "image/jpeg", Set.of(".jpg", ".jpeg"),
            "image/png", Set.of(".png"),
            "image/webp", Set.of(".webp"),
            "image/gif", Set.of(".gif"),
            "video/mp4", Set.of(".mp4"),
            "video/quicktime", Set.of(".mov")
    );

    private final S3Client s3Client;
    private final S3Presigner s3Presigner;

    @Value("${minio.bucket-name}")
    private String bucketName;

    @Value("${minio.public-url}")
    private String publicUrl;

    public PresignedUrlResponse generatePresignedUrl(PresignedUrlRequest request, String userId) {
        String normalizedMime = normalizeAndValidateMime(request.contentType());
        String extension = validateAndMatchExtension(request.fileName(), normalizedMime);
        String contentType = normalizedMime;

        String uniqueFileName = UUID.randomUUID() + extension;

        try {
            PutObjectRequest objectRequest = PutObjectRequest.builder()
                    .bucket(bucketName)
                    .key(uniqueFileName)
                    .contentType(contentType)
                    .build();

            PutObjectPresignRequest presignRequest = PutObjectPresignRequest.builder()
                    .signatureDuration(PRESIGNED_URL_DURATION)
                    .putObjectRequest(objectRequest)
                    .build();

            PresignedPutObjectRequest presignedRequest = s3Presigner.presignPutObject(presignRequest);
            String uploadUrl = presignedRequest.url().toString();

            String baseUrl = publicUrl.endsWith("/") ? publicUrl.substring(0, publicUrl.length() - 1) : publicUrl;
            String fileUrl = baseUrl + "/" + bucketName + "/" + uniqueFileName;

            log.info("User {} đã tạo Presigned URL cho fileName: {}", userId, uniqueFileName);
            return new PresignedUrlResponse(uploadUrl, fileUrl, uniqueFileName);
        } catch (Exception e) {
            log.error("Không thể tạo Presigned URL: {}", e.getMessage(), e);
            throw new BusinessException(ErrorCode.PRESIGNED_URL_FAILED);
        }
    }

    public MediaUploadResponse uploadFile(MultipartFile file, String userId) {
        validateFile(file);
        return doUpload(file, userId);
    }

    public List<MediaUploadResponse> uploadMultipleFiles(List<MultipartFile> files, String userId) {
        if (files == null || files.isEmpty()) {
            throw new BusinessException(ErrorCode.FILE_EMPTY);
        }

        if (files.size() > MAX_BATCH_FILE_COUNT) {
            log.warn("User {} cố gắng upload {} tệp, vượt quá giới hạn cho phép là {}", userId, files.size(), MAX_BATCH_FILE_COUNT);
            throw new BusinessException(ErrorCode.TOO_MANY_FILES);
        }

        // Validate toàn bộ trước khi bắt đầu upload (fail-fast để bảo toàn tính toàn vẹn dữ liệu)
        for (MultipartFile file : files) {
            validateFile(file);
        }

        return files.stream()
                .map(file -> doUpload(file, userId))
                .toList();
    }

    private MediaUploadResponse doUpload(MultipartFile file, String userId) {
        try {
            String originalFilename = file.getOriginalFilename();
            String extension = getExtension(originalFilename);
            String uniqueFileName = UUID.randomUUID() + extension;

            var putObj = PutObjectRequest.builder()
                    .bucket(bucketName)
                    .key(uniqueFileName)
                    .contentType(file.getContentType())
                    .build();

            s3Client.putObject(putObj, RequestBody.fromInputStream(
                    file.getInputStream(), file.getSize())
            );

            String baseUrl = publicUrl.endsWith("/") ? publicUrl.substring(0, publicUrl.length() - 1) : publicUrl;
            String fileUrl = baseUrl + "/" + bucketName + "/" + uniqueFileName;
            log.info("User {} đã upload file thành công: {}", userId, uniqueFileName);

            String resultFileName = (originalFilename != null && !originalFilename.isBlank()) ? originalFilename : uniqueFileName;
            return new MediaUploadResponse(fileUrl, resultFileName, file.getSize(), file.getContentType());
        } catch (IOException e) {
            log.error("Lỗi khi đọc file upload", e);
            throw new BusinessException(ErrorCode.UNCATEGORIZED_EXCEPTION);
        }
    }

    private void validateFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException(ErrorCode.FILE_EMPTY);
        }

        if (file.getSize() > MAX_FILE_SIZE) {
            log.warn("File upload vượt quá dung lượng tối đa ({} bytes > {} bytes)", file.getSize(), MAX_FILE_SIZE);
            throw new BusinessException(ErrorCode.FILE_TOO_LARGE);
        }

        String normalizedMime = normalizeAndValidateMime(file.getContentType());
        validateAndMatchExtension(file.getOriginalFilename(), normalizedMime);

        validateMagicBytes(file, normalizedMime);
    }

    private String normalizeAndValidateMime(String contentType) {
        if (contentType == null) {
            log.warn("MIME type không được hỗ trợ hoặc bị thiếu");
            throw new BusinessException(ErrorCode.INVALID_FILE_TYPE);
        }
        String normalized = contentType.toLowerCase(Locale.ROOT);
        if (!MIME_TO_EXTENSIONS.containsKey(normalized)) {
            log.warn("MIME type không được hỗ trợ hoặc độc hại: {}", contentType);
            throw new BusinessException(ErrorCode.INVALID_FILE_TYPE);
        }
        return normalized;
    }

    private String validateAndMatchExtension(String fileName, String normalizedMime) {
        String extension = getExtension(fileName);
        Set<String> expectedExtensions = MIME_TO_EXTENSIONS.get(normalizedMime);
        if (extension.isEmpty() || !expectedExtensions.contains(extension)) {
            log.warn("Đuôi mở rộng '{}' không hợp lệ hoặc không khớp MIME type '{}'", extension, normalizedMime);
            throw new BusinessException(ErrorCode.INVALID_FILE_TYPE);
        }
        return extension;
    }

    private void validateMagicBytes(MultipartFile file, String normalizedMime) {
        byte[] header = new byte[16];
        int bytesRead;
        try (var is = file.getInputStream()) {
            bytesRead = is.readNBytes(header, 0, 16);
        } catch (IOException e) {
            log.error("Không thể đọc stream của file upload để kiểm tra Magic Bytes: {}", e.getMessage(), e);
            throw new BusinessException(ErrorCode.UNCATEGORIZED_EXCEPTION);
        }

        if (bytesRead < 4 || !matchesExpectedBinaryHeader(normalizedMime, header, bytesRead)) {
            log.warn("Nội dung nhị phân (Magic Bytes) không khớp với MIME type khai báo: {}", normalizedMime);
            throw new BusinessException(ErrorCode.INVALID_FILE_TYPE);
        }
    }

    private boolean matchesExpectedBinaryHeader(String normalizedMime, byte[] header, int length) {
        return switch (normalizedMime) {
            case "image/jpeg" -> (header[0] & 0xFF) == 0xFF
                    && (header[1] & 0xFF) == 0xD8
                    && (header[2] & 0xFF) == 0xFF;
            case "image/png" -> length >= 8
                    && (header[0] & 0xFF) == 0x89
                    && header[1] == 0x50 // 'P'
                    && header[2] == 0x4E // 'N'
                    && header[3] == 0x47 // 'G'
                    && header[4] == 0x0D
                    && header[5] == 0x0A
                    && header[6] == 0x1A
                    && header[7] == 0x0A;
            case "image/gif" -> header[0] == 0x47 // 'G'
                    && header[1] == 0x49 // 'I'
                    && header[2] == 0x46 // 'F'
                    && header[3] == 0x38; // '8'
            case "image/webp" -> length >= 12
                    && header[0] == 0x52 // 'R'
                    && header[1] == 0x49 // 'I'
                    && header[2] == 0x46 // 'F'
                    && header[3] == 0x46 // 'F'
                    && header[8] == 0x57 // 'W'
                    && header[9] == 0x45 // 'E'
                    && header[10] == 0x42 // 'B'
                    && header[11] == 0x50; // 'P'
            case "video/mp4" -> isBoxType(header, length, 0x66, 0x74, 0x79, 0x70); // ftyp
            case "video/quicktime" -> isBoxType(header, length, 0x66, 0x74, 0x79, 0x70) // ftyp
                    || isBoxType(header, length, 0x6D, 0x6F, 0x6F, 0x76) // moov
                    || isBoxType(header, length, 0x77, 0x69, 0x64, 0x65) // wide
                    || isBoxType(header, length, 0x6D, 0x64, 0x61, 0x74); // mdat
            default -> false;
        };
    }

    private boolean isBoxType(byte[] header, int length, int b4, int b5, int b6, int b7) {
        return length >= 8
                && header[4] == b4
                && header[5] == b5
                && header[6] == b6
                && header[7] == b7;
    }

    private String getExtension(String fileName) {
        if (fileName != null && fileName.contains(".")) {
            return fileName.substring(fileName.lastIndexOf(".")).toLowerCase(Locale.ROOT);
        }
        return "";
    }
}
