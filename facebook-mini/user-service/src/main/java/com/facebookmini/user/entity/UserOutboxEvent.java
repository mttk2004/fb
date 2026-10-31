package com.facebookmini.user.entity;

import com.facebookmini.common.outbox.BaseOutboxEvent;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.SuperBuilder;

@Entity
@Table(name = "user_outbox_events")
@Getter
@Setter
@NoArgsConstructor
@SuperBuilder
public class UserOutboxEvent extends BaseOutboxEvent {
}
