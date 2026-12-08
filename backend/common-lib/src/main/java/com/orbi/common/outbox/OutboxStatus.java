package com.orbi.common.outbox;

public enum OutboxStatus {
    PENDING,
    SENDING,
    SENT,
    PROCESSED,
    DEAD_LETTER
}
