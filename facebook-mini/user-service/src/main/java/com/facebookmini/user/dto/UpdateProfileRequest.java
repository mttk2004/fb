package com.facebookmini.user.dto;

import com.facebookmini.common.validation.MinAge;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record UpdateProfileRequest(
        @Size(max = 100, message = "Họ và tên không được vượt quá 100 ký tự")
        String fullName,

        @Size(max = 50, message = "Họ không được vượt quá 50 ký tự")
        String firstName,

        @Size(max = 50, message = "Tên không được vượt quá 50 ký tự")
        String lastName,

        @Size(max = 1000, message = "Đường dẫn ảnh đại diện không hợp lệ")
        String avatarUrl,

        @Size(max = 1000, message = "Đường dẫn ảnh bìa không hợp lệ")
        String coverUrl,

        @MinAge(13)
        LocalDate dob,

        @Pattern(regexp = "^(?i)(MALE|FEMALE|OTHER)$", message = "Giới tính chỉ được là MALE, FEMALE hoặc OTHER")
        String gender,

        @Size(max = 200, message = "Tiểu sử không được vượt quá 200 ký tự")
        String bio
) {
    public boolean isEmpty() {
        return (fullName == null || fullName.isBlank())
                && (firstName == null || firstName.isBlank())
                && (lastName == null || lastName.isBlank())
                && (avatarUrl == null || avatarUrl.isBlank())
                && (coverUrl == null || coverUrl.isBlank())
                && dob == null
                && (gender == null || gender.isBlank())
                && bio == null;
    }
}
