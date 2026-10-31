package com.facebookmini.post.entity;


import com.facebookmini.common.entity.BaseEntity;
import com.facebookmini.common.snowflake.SnowflakeGenerated;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.SQLRestriction;

@Entity
@Table(name = "post_comments")
@Getter
@Setter
@SQLRestriction("deleted = false")
public class PostComment extends BaseEntity {
    @Id
    @SnowflakeGenerated
    private String id;

    @Column(name = "post_id", nullable = false)
    private String postId;

    @Column(name = "user_id", nullable = false)
    private String userId;

    @Column(name = "parent_id")
    private String parentId;

    @Column(nullable = false)
    private String content;

    @Column(name = "is_edited", nullable = false)
    private boolean isEdited = false;
}
