package com.facebookmini.common.outbox;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class OutboxEventPublisherHelper {

    private final ObjectMapper objectMapper;

    public String serializePayload(Object eventPayload) {
        try {
            return objectMapper.writeValueAsString(eventPayload);
        } catch (JsonProcessingException e) {
            log.error("Không thể serialize payload sang JSON: {}", e.getMessage(), e);
            throw new RuntimeException("Lỗi serialize outbox event payload", e);
        }
    }

    public <T extends BaseOutboxEvent> T buildEvent(
            T event,
            String aggregateType,
            String aggregateId,
            String eventType,
            Object payload
    ) {
        event.setId(UUID.randomUUID().toString());
        event.setAggregateType(aggregateType);
        event.setAggregateId(aggregateId);
        event.setEventType(eventType);
        event.setPayload(serializePayload(payload));
        event.setStatus(OutboxStatus.PENDING.name());
        event.setRetryCount(0);
        event.setCreatedAt(Instant.now());
        return event;
    }

    public <T extends BaseOutboxEvent> T buildEvent(
            T event,
            String aggregateType,
            String aggregateId,
            OutboxEventType eventType,
            Object payload
    ) {
        return buildEvent(event, aggregateType, aggregateId, eventType.name(), payload);
    }
}
