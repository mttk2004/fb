package com.facebookmini.common.snowflake;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.Collections;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import static org.junit.jupiter.api.Assertions.*;

class SnowflakeIdGeneratorTest {

    @Test
    void testNextId_MonotonicallyIncreasing() {
        SnowflakeIdGenerator generator = new SnowflakeIdGenerator(1, 1);
        long id1 = generator.nextId();
        long id2 = generator.nextId();
        long id3 = generator.nextId();

        assertTrue(id1 > 0, "ID phải là số dương");
        assertTrue(id2 > id1, "ID sau phải lớn hơn ID trước (tăng dần đơn điệu)");
        assertTrue(id3 > id2, "ID sau phải lớn hơn ID trước (tăng dần đơn điệu)");
    }

    @Test
    void testExtractInstant() {
        long beforeMs = System.currentTimeMillis();
        SnowflakeIdGenerator generator = new SnowflakeIdGenerator(2, 3);
        long id = generator.nextId();
        long afterMs = System.currentTimeMillis();

        Instant instant = SnowflakeIdGenerator.extractInstant(id);
        long extractedMs = instant.toEpochMilli();

        assertTrue(extractedMs >= beforeMs && extractedMs <= afterMs,
                "Thời gian trích xuất từ ID phải khớp với thời điểm sinh ID");
    }

    @Test
    void testMultiThreadedNoCollisions() throws InterruptedException {
        SnowflakeIdGenerator generator = new SnowflakeIdGenerator(1, 1);
        int threadCount = 10;
        int idsPerThread = 1000;
        int totalIds = threadCount * idsPerThread;

        Set<Long> generatedIds = Collections.newSetFromMap(new ConcurrentHashMap<>());
        CountDownLatch latch = new CountDownLatch(threadCount);
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);

        for (int i = 0; i < threadCount; i++) {
            executor.submit(() -> {
                try {
                    for (int j = 0; j < idsPerThread; j++) {
                        generatedIds.add(generator.nextId());
                    }
                } finally {
                    latch.countDown();
                }
            });
        }

        latch.await();
        executor.shutdown();

        assertEquals(totalIds, generatedIds.size(), "Không được có bất kỳ ID nào bị trùng lặp giữa các luồng");
    }
}
