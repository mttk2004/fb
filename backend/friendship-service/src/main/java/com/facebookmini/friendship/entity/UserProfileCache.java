package com.facebookmini.friendship.entity;


import com.facebookmini.common.constant.CommonConstants;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "user_profiles_cache")
@Getter
@Setter
public class UserProfileCache {
    @Id
    private String userId;
    private String username;
    private String displayName;
    private String avatarUrl;
    private Boolean isVerified = false;
    private Instant updatedAt = Instant.now();

    public String getEffectiveDisplayName() {
        return CommonConstants.resolveDisplayName(this.displayName);
    }
}
