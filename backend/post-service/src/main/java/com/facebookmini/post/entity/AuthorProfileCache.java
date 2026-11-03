package com.facebookmini.post.entity;

import com.facebookmini.common.constant.CommonConstants;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "author_profiles_cache")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class AuthorProfileCache {

    @Id
    @Column(name = "user_id")
    private String userId;

    @Column(name = "username")
    private String username;

    @Column(name = "display_name", nullable = false)
    private String displayName;

    @Column(name = "avatar_url", length = 1000)
    private String avatarUrl;

    @Column(name = "is_verified", nullable = false)
    private Boolean isVerified = false;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public String getEffectiveDisplayName() {
        return CommonConstants.resolveDisplayName(this.displayName);
    }
}
