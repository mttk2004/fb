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
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class MediaService {

    private static final int MAX_BATCH_FILE_COUNT = 10;
    private static final long MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
    private static final Duration PRESIGNED_URL_DURATION = Duration.ofMinutes(5);
    private static final Set<String> ALLOWED_MIME_TYPES = Set.of(
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
            "video/mp4",
            "video/quicktime"
    );

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            ".jpg",
            ".jpeg",
            ".png",
            ".webp",
            ".gif",
            ".mp4",
            ".mov"
    );

    private final S3Client s3Client;
    private final S3Presigner s3Presigner;

    @Value("${minio.bucket-name}")
    private String bucketName;

    @Value("${minio.public-url}")
    private String publicUrl;

    public PresignedUrlResponse generatePresignedUrl(PresignedUrlRequest request, String userId) {
        String contentType = request.contentType();
        if (contentType == null || !ALLOWED_MIME_TYPES.contains(contentType.toLowerCase(Locale.ROOT))) {
            log.warn("MIME type presigned URL không được hỗ trợ: {}", contentType);
            throw new BusinessException(ErrorCode.INVALID_FILE_TYPE);
        }

        String extension = getExtension(request.fileName());
        if (extension.isEmpty() || !ALLOWED_EXTENSIONS.contains(extension.toLowerCase(Locale.ROOT))) {
            log.warn("Đuôi tệp presigned URL không hợp lệ: {}", extension);
            throw new BusinessException(ErrorCode.INVALID_FILE_TYPE);
        }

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

        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_MIME_TYPES.contains(contentType.toLowerCase(Locale.ROOT))) {
            log.warn("MIME type không được hỗ trợ hoặc độc hại: {}", contentType);
            throw new BusinessException(ErrorCode.INVALID_FILE_TYPE);
        }

        String extension = getExtension(file.getOriginalFilename());
        if (extension.isEmpty() || !ALLOWED_EXTENSIONS.contains(extension.toLowerCase(Locale.ROOT))) {
            log.warn("Đuôi mở rộng tập tin không hợp lệ: {}", extension);
            throw new BusinessException(ErrorCode.INVALID_FILE_TYPE);
        }

        validateMagicBytes(file);
    }

    private void validateMagicBytes(MultipartFile file) {
        byte[] header = new byte[16];
        int bytesRead;
        try (var is = file.getInputStream()) {
            bytesRead = is.readNBytes(header, 0, 16);
        } catch (IOException e) {
            log.error("Không thể đọc stream của file upload để kiểm tra Magic Bytes: {}", e.getMessage(), e);
            throw new BusinessException(ErrorCode.UNCATEGORIZED_EXCEPTION);
        }

        if (bytesRead < 4 || !isAllowedBinaryHeader(header, bytesRead)) {
            log.warn("Nội dung nhị phân (Magic Bytes) không hợp lệ hoặc không khớp với định dạng tệp được phép");
            throw new BusinessException(ErrorCode.INVALID_FILE_TYPE);
        }
    }

    private boolean isAllowedBinaryHeader(byte[] header, int length) {
        // 1. JPEG: FF D8 FF
        if (length >= 3 && (header[0] & 0xFF) == 0xFF && (header[1] & 0xFF) == 0xD8 && (header[2] & 0xFF) == 0xFF) {
            return true;
        }

        // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
        if (length >= 8
                && (header[0] & 0xFF) == 0x89
                && header[1] == 0x50 // 'P'
                && header[2] == 0x4E // 'N'
                && header[3] == 0x47 // 'G'
                && header[4] == 0x0D
                && header[5] == 0x0A
                && header[6] == 0x1A
                && header[7] == 0x0A) {
            return true;
        }

        // 3. GIF: GIF8 (47 49 46 38)
        if (length >= 4
                && header[0] == 0x47 // 'G'
                && header[1] == 0x49 // 'I'
                && header[2] == 0x46 // 'F'
                && header[3] == 0x38) { // '8'
            return true;
        }

        // 4. WEBP: RIFF....WEBP (Bytes 0-3: "RIFF", Bytes 8-11: "WEBP")
        if (length >= 12
                && header[0] == 0x52 // 'R'
                && header[1] == 0x49 // 'I'
                && header[2] == 0x46 // 'F'
                && header[3] == 0x46 // 'F'
                && header[8] == 0x57 // 'W'
                && header[9] == 0x45 // 'E'
                && header[10] == 0x42 // 'B'
                && header[11] == 0x50) { // 'P'
            return true;
        }

        // 5. MP4 / MOV: ISO Box Header chứa 'ftyp' tại byte 4-7
        if (length >= 8
                && header[4] == 0x66 // 'f'
                && header[5] == 0x74 // 't'
                && header[6] == 0x79 // 'y'
                && header[7] == 0x70) { // 'p'
            return true;
        }

        // 6. QuickTime MOV khác: moov / wide / mdat tại byte 4-7
        if (length >= 8) {
            boolean isMoov = header[4] == 0x6D && header[5] == 0x6F && header[6] == 0x6F && header[7] == 0x76; // moov
            boolean isWide = header[4] == 0x77 && header[5] == 0x69 && header[6] == 0x64 && header[7] == 0x65; // wide
            boolean isMdat = header[4] == 0x6D && header[5] == 0x64 && header[6] == 0x61 && header[7] == 0x74; // mdat
            if (isMoov || isWide || isMdat) {
                return true;
            }
        }

        return false;
    }

    private String getExtension(String fileName) {
        if (fileName != null && fileName.contains(".")) {
            return fileName.substring(fileName.lastIndexOf(".")).toLowerCase(Locale.ROOT);
        }
        return "";
    }
}
