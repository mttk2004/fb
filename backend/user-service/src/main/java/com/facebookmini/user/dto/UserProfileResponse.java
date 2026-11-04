package com.facebookmini.user.dto;

import com.facebookmini.common.constant.CommonConstants;
import com.facebookmini.user.entity.UserProfile;

import java.time.Instant;
import java.time.LocalDate;

public record UserProfileResponse(
        String id,
        String userId,
        String username,
        String firstName,
        String lastName,
        String fullName,
        String avatarUrl,
        String coverUrl,
        LocalDate dob,
        String gender,
        String bio,
        Boolean isVerified,
        String role,
        Boolean isActive,
        Instant createdAt
) {
    public static UserProfileResponse from(UserProfile profile) {
        String full = profile.getFullName();

        if (full == null || full.isBlank()) {
            String fName = profile.getFirstName() != null ? profile.getFirstName().trim() : "";
            String lName = profile.getLastName() != null ? profile.getLastName().trim() : "";
            full = (fName + " " + lName).trim();
        }

        full = CommonConstants.resolveDisplayName(full);

        return new UserProfileResponse(
                profile.getId(),
                profile.getUserId(),
                profile.getUsername(),
                profile.getFirstName(),
                profile.getLastName(),
                full,
                profile.getAvatarUrl(),
                profile.getCoverUrl(),
                profile.getDob(),
                profile.getGender() != null ? profile.getGender().name() : null,
                profile.getBio(),
                Boolean.TRUE.equals(profile.getIsVerified()),
                profile.getRole() != null ? profile.getRole() : "ROLE_USER",
                Boolean.TRUE.equals(profile.getIsActive()),
                profile.getCreatedAt()
        );
    }

    public UserProfileResponse sanitizeForGuest() {
        return new UserProfileResponse(
                this.id(),
                this.userId(),
                this.username(),
                this.firstName(),
                this.lastName(),
                this.fullName(),
                this.avatarUrl(),
                this.coverUrl(),
                null, // Ẩn ngày sinh nhạy cảm đối với khách vãng lai
                this.gender(),
                this.bio(),
                this.isVerified(),
                this.role(),
                this.isActive(),
                this.createdAt()
        );
    }
}
