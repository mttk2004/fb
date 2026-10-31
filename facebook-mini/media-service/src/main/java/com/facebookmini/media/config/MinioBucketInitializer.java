package com.facebookmini.media.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;

@Component
@RequiredArgsConstructor
@Slf4j
public class MinioBucketInitializer implements ApplicationRunner {

    private final S3Client s3Client;

    @Value("${minio.bucket-name}")
    private String bucketName;

    private static final int MAX_RETRIES = 5;
    private static final long RETRY_DELAY_MS = 2000L;

    @Override
    public void run(ApplicationArguments args) {
        for (int attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
                log.info("Kiểm tra và khởi tạo MinIO bucket '{}' (Lần thử {}/{})...", bucketName, attempt, MAX_RETRIES);
                ensureBucketExists();
                log.info("Khởi tạo MinIO bucket '{}' thành công!", bucketName);
                return;
            } catch (Exception e) {
                log.warn("Chưa thể kết nối tới MinIO (Lần {}/{}): {}", attempt, MAX_RETRIES, e.getMessage());
                if (attempt < MAX_RETRIES) {
                    try {
                        Thread.sleep(RETRY_DELAY_MS);
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        log.error("Tiến trình chờ khởi tạo MinIO bị gián đoạn");
                        return;
                    }
                } else {
                    log.error("Không thể khởi tạo MinIO bucket sau {} lần thử: {}", MAX_RETRIES, e.getMessage());
                }
            }
        }
    }

    private void ensureBucketExists() {
        try {
            s3Client.headBucket(HeadBucketRequest.builder().bucket(bucketName).build());
        } catch (S3Exception e) {
            log.info("Bucket chưa tồn tại, đang tiến hành tạo mới: {}", bucketName);
            s3Client.createBucket(CreateBucketRequest.builder().bucket(bucketName).build());

            String policy = """
                {
                  "Version": "2012-10-17",
                  "Statement": [
                    {
                      "Effect": "Allow",
                      "Principal": "*",
                      "Action": ["s3:GetObject"],
                      "Resource": ["arn:aws:s3:::%s/*"]
                    }
                  ]
                }
            """.formatted(bucketName);

            s3Client.putBucketPolicy(PutBucketPolicyRequest.builder()
                    .bucket(bucketName)
                    .policy(policy)
                    .build());
        }
    }
}
