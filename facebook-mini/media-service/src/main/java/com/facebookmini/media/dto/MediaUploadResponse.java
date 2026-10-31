package com.facebookmini.media.dto;

import java.io.Serializable;

/**
 * DTO chuẩn hóa phản hồi khi tải tệp lên hệ thống lưu trữ media.
 *
 * @param url         đường dẫn URL công khai để truy cập tệp
 * @param fileName    tên tệp tin
 * @param size        kích thước tệp tin (bytes)
 * @param contentType kiểu định dạng MIME-type của tệp tin
 */
public record MediaUploadResponse(
        String url,
        String fileName,
        long size,
        String contentType
) implements Serializable {}
