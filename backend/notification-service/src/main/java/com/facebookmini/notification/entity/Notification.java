package com.facebookmini.notification.entity;

import com.facebookmini.common.entity.BaseEntity;
import com.facebookmini.common.event.NotificationType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.*;
import org.hibernate.annotations.SQLRestriction;

@Entity
@Table(name = "notifications")
@SQLRestriction("deleted = false")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Notification extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @Column(name = "event_id", unique = true)
    private String eventId;

    @Column(name = "recipient_id", nullable = false)
    private String recipientId;

    @Column(name = "actor_id", nullable = false)
    private String actorId;

    @Column(name = "actor_name")
    private String actorName;

    @Column(name = "actor_avatar_url", columnDefinition = "TEXT")
    private String actorAvatarUrl;

    @Enumerated(EnumType.STRING)
    @Column(name = "action_type", nullable = false)
    private NotificationType actionType;

    @Column(name = "target_id")
    private String targetId;

    @Column(name = "content", nullable = false, columnDefinition = "TEXT")
    private String content;

    @Column(name = "is_read", nullable = false)
    private boolean isRead;
}
