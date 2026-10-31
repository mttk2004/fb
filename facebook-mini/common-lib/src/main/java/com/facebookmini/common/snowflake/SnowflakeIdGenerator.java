package com.facebookmini.common.snowflake;

import java.time.Instant;

/**
 * Twitter Snowflake 64-bit ID Generator.
 * 
 * Cấu trúc 64-bit:
 * - 1 bit: Luôn là 0 (đảm bảo số dương trong kiểu Long có dấu)
 * - 41 bits: Timestamp tính bằng mili-giây từ EPOCH tuỳ chỉnh (~69.7 năm)
 * - 5 bits: Datacenter ID (0 - 31)
 * - 5 bits: Worker ID (0 - 31)
 * - 12 bits: Sequence counter (0 - 4095 ID trong mỗi mili-giây)
 */
public class SnowflakeIdGenerator {

    // Custom Epoch: 2024-01-01 00:00:00 UTC (1704067200000 ms)
    public static final long DEFAULT_CUSTOM_EPOCH = 1704067200000L;

    private static final long WORKER_ID_BITS = 5L;
    private static final long DATACENTER_ID_BITS = 5L;
    private static final long MAX_WORKER_ID = ~(-1L << WORKER_ID_BITS);
    private static final long MAX_DATACENTER_ID = ~(-1L << DATACENTER_ID_BITS);
    private static final long SEQUENCE_BITS = 12L;

    private static final long WORKER_ID_SHIFT = SEQUENCE_BITS;
    private static final long DATACENTER_ID_SHIFT = SEQUENCE_BITS + WORKER_ID_BITS;
    private static final long TIMESTAMP_LEFT_SHIFT = SEQUENCE_BITS + WORKER_ID_BITS + DATACENTER_ID_BITS;
    private static final long SEQUENCE_MASK = ~(-1L << SEQUENCE_BITS);

    private final long epoch;
    private final long workerId;
    private final long datacenterId;

    private long sequence = 0L;
    private long lastTimestamp = -1L;

    private static final SnowflakeIdGenerator DEFAULT_INSTANCE = new SnowflakeIdGenerator();

    public static SnowflakeIdGenerator getInstance() {
        return DEFAULT_INSTANCE;
    }

    public SnowflakeIdGenerator() {
        this(resolveWorkerId(), resolveDatacenterId(), DEFAULT_CUSTOM_EPOCH);
    }

    public SnowflakeIdGenerator(long workerId, long datacenterId) {
        this(workerId, datacenterId, DEFAULT_CUSTOM_EPOCH);
    }

    public SnowflakeIdGenerator(long workerId, long datacenterId, long epoch) {
        if (workerId > MAX_WORKER_ID || workerId < 0) {
            throw new IllegalArgumentException(String.format("Worker ID can't be greater than %d or less than 0", MAX_WORKER_ID));
        }
        if (datacenterId > MAX_DATACENTER_ID || datacenterId < 0) {
            throw new IllegalArgumentException(String.format("Datacenter ID can't be greater than %d or less than 0", MAX_DATACENTER_ID));
        }
        this.workerId = workerId;
        this.datacenterId = datacenterId;
        this.epoch = epoch;
    }

    /**
     * Sinh số nguyên 64-bit Snowflake ID tiếp theo (Thread-safe).
     */
    public synchronized long nextId() {
        long timestamp = timeGen();

        if (timestamp < lastTimestamp) {
            long offset = lastTimestamp - timestamp;
            if (offset <= 5) {
                try {
                    wait(offset << 1);
                    timestamp = timeGen();
                    if (timestamp < lastTimestamp) {
                        throw new IllegalStateException(String.format("Clock moved backwards. Refusing to generate id for %d ms", lastTimestamp - timestamp));
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException("Interrupted while waiting for clock to catch up", e);
                }
            } else {
                throw new IllegalStateException(String.format("Clock moved backwards by %d ms. Refusing to generate id.", offset));
            }
        }

        if (lastTimestamp == timestamp) {
            sequence = (sequence + 1) & SEQUENCE_MASK;
            if (sequence == 0) {
                timestamp = tilNextMillis(lastTimestamp);
            }
        } else {
            sequence = 0L;
        }

        lastTimestamp = timestamp;

        return ((timestamp - epoch) << TIMESTAMP_LEFT_SHIFT)
                | (datacenterId << DATACENTER_ID_SHIFT)
                | (workerId << WORKER_ID_SHIFT)
                | sequence;
    }

    /**
     * Sinh Snowflake ID trả về chuỗi String (An toàn tuyệt đối cho JSON & Frontend JavaScript).
     */
    public String nextIdStr() {
        return String.valueOf(nextId());
    }

    /**
     * Trích xuất thời điểm tạo (Instant) trực tiếp từ Snowflake ID.
     */
    public static Instant extractInstant(long snowflakeId) {
        return extractInstant(snowflakeId, DEFAULT_CUSTOM_EPOCH);
    }

    public static Instant extractInstant(long snowflakeId, long epoch) {
        long timestamp = (snowflakeId >> TIMESTAMP_LEFT_SHIFT) + epoch;
        return Instant.ofEpochMilli(timestamp);
    }

    public static Instant extractInstant(String snowflakeIdStr) {
        return extractInstant(Long.parseLong(snowflakeIdStr));
    }

    protected long tilNextMillis(long lastTimestamp) {
        long timestamp = timeGen();
        while (timestamp <= lastTimestamp) {
            timestamp = timeGen();
        }
        return timestamp;
    }

    protected long timeGen() {
        return System.currentTimeMillis();
    }

    private static long resolveWorkerId() {
        String env = System.getenv("SNOWFLAKE_WORKER_ID");
        if (env != null && !env.isBlank()) {
            try {
                return Long.parseLong(env.trim()) & MAX_WORKER_ID;
            } catch (NumberFormatException ignored) {
            }
        }
        return 1L;
    }

    private static long resolveDatacenterId() {
        String env = System.getenv("SNOWFLAKE_DATACENTER_ID");
        if (env != null && !env.isBlank()) {
            try {
                return Long.parseLong(env.trim()) & MAX_DATACENTER_ID;
            } catch (NumberFormatException ignored) {
            }
        }
        return 1L;
    }
}
