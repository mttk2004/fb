package com.facebookmini.common.outbox;

/**
 * Event chuyên biệt dùng để kích hoạt Outbox Publisher xử lý ngay sau khi database transaction commit thành công.
 * Tránh việc lắng nghe Object chung chung gây lãng phí tài nguyên và rò rỉ JPA entity.
 */
public record OutboxTriggerEvent(
        String aggregateType,
        String aggregateId
) {
    public static OutboxTriggerEvent of(String aggregateType, String aggregateId) {
        return new OutboxTriggerEvent(aggregateType, aggregateId);
    }
}
