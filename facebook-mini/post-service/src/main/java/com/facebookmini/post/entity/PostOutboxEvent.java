package com.facebookmini.post.entity;

import com.facebookmini.common.outbox.BaseOutboxEvent;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.SuperBuilder;

@Entity
@Table(name = "post_outbox_events")
@Getter
@Setter
@NoArgsConstructor
@SuperBuilder
public class PostOutboxEvent extends BaseOutboxEvent {
}
