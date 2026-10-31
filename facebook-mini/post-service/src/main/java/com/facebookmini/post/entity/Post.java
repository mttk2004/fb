package com.facebookmini.post.entity;


import com.facebookmini.common.entity.BaseEntity;
import com.facebookmini.common.snowflake.SnowflakeGenerated;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.SQLRestriction;
import org.hibernate.type.SqlTypes;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "posts")
@Getter
@Setter
@SQLRestriction("deleted = false")
public class Post extends BaseEntity {
    @Id
    @SnowflakeGenerated
    private String id;

    @Column(name = "user_id", nullable = false)
    private String userId;

    @Column(nullable = false)
    private String content;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private PostVisibility visibility;

    // Hibernate 6 sẽ tự động chuyển List<String> của Java thành chuỗi JSON trong PostgreSQL
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "media_urls", columnDefinition = "jsonb")
    private List<String> mediaUrls = new ArrayList<>();

    @Column(name = "is_edited", nullable = false)
    private boolean isEdited = false;
}
