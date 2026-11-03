package com.facebookmini.user.entity;


import com.facebookmini.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.SQLRestriction;

import java.time.LocalDate;

@Entity
@Table(name = "user_profiles")
@Getter
@Setter
@SQLRestriction("deleted = false")
public class UserProfile extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    // KHÔNG dùng @ManyToOne. Ở Microservices, ta liên kết qua ID vật lý thay vì khóa ngoại
    @Column(name = "user_id", unique = true, nullable = false)
    private String userId;

    @Column(name = "username", length = 50, unique = true)
    private String username;

    @Column(name = "full_name", length = 100)
    private String fullName;

    @Column(name = "first_name")
    private String firstName;

    @Column(name = "last_name")
    private String lastName;

    @Column(name = "avatar_url", length = 1000)
    private String avatarUrl;

    @Column(name = "cover_url", length = 1000)
    private String coverUrl;

    @Column(name = "dob")
    private LocalDate dob;

    @Enumerated(EnumType.STRING)
    @Column(name = "gender", length = 20)
    private Gender gender;

    @Column(name = "bio", length = 200)
    private String bio;

    @Column(name = "is_verified", nullable = false)
    private Boolean isVerified = false;

    @Column(name = "verified_at")
    private java.time.Instant verifiedAt;

    @Column(name = "role", nullable = false, length = 20)
    private String role = "ROLE_USER";

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    /**
     * Đồng bộ hóa nhất quán giữa fullName và cặp (firstName, lastName).
     * - Nếu newFullName có giá trị: ưu tiên fullName và tự động phân rã thành firstName/lastName.
     * - Nếu chỉ có newFirstName hoặc newLastName: cập nhật tương ứng và tự động ghép thành fullName.
     */
    public void syncName(String newFullName, String newFirstName, String newLastName) {
        if (newFullName != null && !newFullName.isBlank()) {
            this.fullName = newFullName.trim();
            int lastSpace = this.fullName.lastIndexOf(' ');
            if (lastSpace > 0) {
                this.firstName = this.fullName.substring(0, lastSpace).trim();
                this.lastName = this.fullName.substring(lastSpace + 1).trim();
            } else {
                this.firstName = this.fullName;
                this.lastName = "";
            }
        } else if (newFirstName != null || newLastName != null) {
            if (newFirstName != null) {
                this.firstName = newFirstName.trim();
            }
            if (newLastName != null) {
                this.lastName = newLastName.trim();
            }
            String fName = this.firstName != null ? this.firstName : "";
            String lName = this.lastName != null ? this.lastName : "";
            this.fullName = (fName + " " + lName).trim();
        }
    }
}
