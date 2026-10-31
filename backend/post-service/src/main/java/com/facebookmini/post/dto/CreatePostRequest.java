package com.facebookmini.post.dto;

import com.facebookmini.post.entity.PostVisibility;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record CreatePostRequest(
        @Size(max = 5000, message = "Nội dung bài viết không được vượt quá 5.000 ký tự")
        String content,

        @NotNull(message = "Chế độ hiển thị không được để trống")
        PostVisibility visibility,

        @Size(max = 10, message = "Chỉ được phép đính kèm tối đa 10 hình ảnh hoặc video")
        List<@NotBlank(message = "Đường dẫn media không được để trống") @Size(max = 1000, message = "Đường dẫn media không được vượt quá 1.000 ký tự") String> mediaUrls // Có thể rỗng nếu chỉ đăng chữ
) {
    public boolean hasContent() {
        return (content != null && !content.isBlank()) || (mediaUrls != null && !mediaUrls.isEmpty());
    }
}
