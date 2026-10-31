package com.facebookmini.post.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateCommentRequest(
        @NotBlank(message = "Nội dung không được để trống")
        @Size(max = 1000, message = "Bình luận không được vượt quá 1.000 ký tự")
        String content,

        @Size(max = 36, message = "Mã bình luận cha không hợp lệ")
        String parentId
) {
    public CreateCommentRequest(String content) {
        this(content, null);
    }
}
