package com.facebookmini.common.policy;

import com.facebookmini.common.dto.ApiResponse;
import com.facebookmini.common.event.NotificationEvent;
import com.facebookmini.common.event.NotificationType;
import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;
import com.facebookmini.common.exception.GlobalExceptionHandler;
import com.facebookmini.common.outbox.BaseOutboxEvent;
import com.facebookmini.common.outbox.OutboxEventPublisherHelper;
import com.facebookmini.common.outbox.OutboxEventType;
import com.facebookmini.common.outbox.OutboxStatus;
import com.facebookmini.common.snowflake.SnowflakeIdGenerator;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.tracing.Span;
import io.micrometer.tracing.TraceContext;
import io.micrometer.tracing.Tracer;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.MessageSourceResolvable;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.method.ParameterValidationResult;
import org.springframework.web.method.annotation.HandlerMethodValidationException;

import java.lang.reflect.Field;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SnowflakeAndOutboxPolicyTest {

    static class TestOutboxEvent extends BaseOutboxEvent {
    }

    @Test
    @DisplayName("OutboxEventPublisherHelper populates UUID, PENDING status, retryCount=0, and JSON payload")
    void outboxHelper_buildEventPopulatesFields() {
        OutboxEventPublisherHelper helper = new OutboxEventPublisherHelper(new ObjectMapper());
        TestOutboxEvent built = helper.buildEvent(
                new TestOutboxEvent(),
                "USER",
                "usr-123",
                OutboxEventType.USER_REGISTERED,
                Map.of("username", "alice")
        );

        assertThat(built.getId()).isNotBlank();
        assertThat(built.getAggregateType()).isEqualTo("USER");
        assertThat(built.getAggregateId()).isEqualTo("usr-123");
        assertThat(built.getEventType()).isEqualTo(OutboxEventType.USER_REGISTERED.name());
        assertThat(built.getPayload()).contains("\"username\":\"alice\"");
        assertThat(built.getStatus()).isEqualTo(OutboxStatus.PENDING.name());
        assertThat(built.getRetryCount()).isZero();
        assertThat(built.getCreatedAt()).isNotNull();
    }

    @Test
    @DisplayName("OutboxEventPublisherHelper wraps JsonProcessingException into RuntimeException")
    void outboxHelper_throwsOnSerializationFailure() throws Exception {
        ObjectMapper broken = mock(ObjectMapper.class);
        when(broken.writeValueAsString(any())).thenThrow(new JsonProcessingException("fail") {});
        OutboxEventPublisherHelper helper = new OutboxEventPublisherHelper(broken);

        assertThatThrownBy(() -> helper.serializePayload(new Object()))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("serialize outbox event payload");
    }

    @Test
    @DisplayName("SnowflakeIdGenerator rejects out-of-range workerId and datacenterId")
    void snowflake_rejectsInvalidWorkerAndDatacenterIds() {
        assertThatThrownBy(() -> new SnowflakeIdGenerator(-1, 0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new SnowflakeIdGenerator(32, 0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new SnowflakeIdGenerator(0, -1)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new SnowflakeIdGenerator(0, 32)).isInstanceOf(IllegalArgumentException.class);
        assertThat(SnowflakeIdGenerator.getInstance()).isNotNull();
    }

    @Test
    @DisplayName("SnowflakeIdGenerator nextIdStr and extractInstant(String) round-trip timestamp")
    void snowflake_nextIdStrAndExtractInstant() {
        long fixedNow = SnowflakeIdGenerator.DEFAULT_CUSTOM_EPOCH + 123_456L;
        SnowflakeIdGenerator gen = new SnowflakeIdGenerator(3, 5) {
            @Override
            protected long timeGen() {
                return fixedNow;
            }
        };

        String idStr = gen.nextIdStr();
        assertThat(SnowflakeIdGenerator.extractInstant(idStr)).isEqualTo(Instant.ofEpochMilli(fixedNow));
    }

    @Test
    @DisplayName("SnowflakeIdGenerator rolls over to next millisecond after 4096 IDs in same ms")
    void snowflake_sequenceRolloverAdvancesTimestamp() {
        AtomicLong clock = new AtomicLong(SnowflakeIdGenerator.DEFAULT_CUSTOM_EPOCH + 5000L);
        AtomicInteger calls = new AtomicInteger();
        SnowflakeIdGenerator gen = new SnowflakeIdGenerator(1, 1) {
            @Override
            protected long timeGen() {
                if (calls.incrementAndGet() > 4096) {
                    return clock.get() + 1;
                }
                return clock.get();
            }
        };

        long prev = -1;
        for (int i = 0; i < 4097; i++) {
            long current = gen.nextId();
            assertThat(current).isGreaterThan(prev);
            prev = current;
        }
        assertThat(SnowflakeIdGenerator.extractInstant(prev))
                .isEqualTo(Instant.ofEpochMilli(clock.get() + 1));
    }

    @Test
    @DisplayName("SnowflakeIdGenerator rejects large clock rollback (> 5ms) immediately")
    void snowflake_largeClockRollbackThrows() {
        AtomicLong clock = new AtomicLong(SnowflakeIdGenerator.DEFAULT_CUSTOM_EPOCH + 10_000L);
        SnowflakeIdGenerator gen = new SnowflakeIdGenerator(1, 1) {
            @Override
            protected long timeGen() {
                return clock.get();
            }
        };

        gen.nextId();
        clock.addAndGet(-10);

        assertThatThrownBy(gen::nextId)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Clock moved backwards");
    }

    @Test
    @DisplayName("SnowflakeIdGenerator handles small clock rollback (<= 5ms): recovers or throws if still behind")
    void snowflake_smallClockRollbackRecoveryAndFailure() {
        long base = SnowflakeIdGenerator.DEFAULT_CUSTOM_EPOCH + 20_000L;
        long[] recoverySequence = {base, base - 2, base};
        AtomicInteger idx1 = new AtomicInteger();
        SnowflakeIdGenerator recovering = new SnowflakeIdGenerator(1, 1) {
            @Override
            protected long timeGen() {
                return recoverySequence[Math.min(idx1.getAndIncrement(), recoverySequence.length - 1)];
            }
        };
        long first = recovering.nextId();
        long second = recovering.nextId();
        assertThat(second).isGreaterThan(first);

        long[] stuckSequence = {base, base - 2, base - 1};
        AtomicInteger idx2 = new AtomicInteger();
        SnowflakeIdGenerator stuck = new SnowflakeIdGenerator(1, 1) {
            @Override
            protected long timeGen() {
                return stuckSequence[Math.min(idx2.getAndIncrement(), stuckSequence.length - 1)];
            }
        };
        stuck.nextId();
        assertThatThrownBy(stuck::nextId)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Clock moved backwards");
    }

    @Test
    @DisplayName("NotificationType.formatMessage covers all 6 notification types")
    void notificationType_formatsAllValues() {
        for (NotificationType type : NotificationType.values()) {
            String msg = type.formatMessage("An");
            assertThat(msg).isNotBlank().contains("An");
        }
        assertThat(NotificationType.SYSTEM_WARNING.formatMessage("Vi phạm"))
                .isEqualTo("Cảnh báo từ Quản trị viên: Vi phạm");
    }

    @Test
    @DisplayName("NotificationEvent constructors and withEventId preserve immutability")
    void notificationEvent_constructorsAndWithEventId() {
        NotificationEvent e5 = new NotificationEvent("r-1", "a-1", NotificationType.LIKE, "p-1", "liked");
        assertThat(e5.eventId()).isNull();
        assertThat(e5.actorName()).isNull();

        NotificationEvent e7 = new NotificationEvent("r-1", "a-1", "Alice", "av.png", NotificationType.COMMENT, "p-1", "commented");
        NotificationEvent withId = e7.withEventId("evt-99");
        assertThat(withId.eventId()).isEqualTo("evt-99");
        assertThat(withId.actorName()).isEqualTo("Alice");
        assertThat(withId.actorAvatarUrl()).isEqualTo("av.png");
        assertThat(e7.eventId()).isNull();
    }

    @Test
    @DisplayName("GlobalExceptionHandler resolves Micrometer tracer span ID, handles null request & HandlerMethodValidationException")
    void globalExceptionHandler_tracerAndMethodValidationBranches() throws Exception {
        GlobalExceptionHandler handler = new GlobalExceptionHandler();
        Tracer tracer = mock(Tracer.class);
        Span span = mock(Span.class);
        TraceContext ctx = mock(TraceContext.class);
        when(tracer.currentSpan()).thenReturn(span);
        when(span.context()).thenReturn(ctx);
        when(ctx.traceId()).thenReturn("otel-trace-001");

        Field tracerField = GlobalExceptionHandler.class.getDeclaredField("tracer");
        tracerField.setAccessible(true);
        tracerField.set(handler, tracer);

        ResponseEntity<ApiResponse<Void>> tracedRes =
                handler.handleBusinessException(new BusinessException(ErrorCode.FORBIDDEN), null);
        assertThat(tracedRes.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(tracedRes.getBody().getTraceId()).isEqualTo("otel-trace-001");

        // Tracer throwing falls back to UUID when request is null
        when(tracer.currentSpan()).thenThrow(new RuntimeException("tracer err"));
        HandlerMethodValidationException hmve = mock(HandlerMethodValidationException.class);
        ParameterValidationResult pvr = mock(ParameterValidationResult.class);
        MethodParameter mp = mock(MethodParameter.class);
        when(mp.getParameterName()).thenReturn(null);
        MessageSourceResolvable resolvable = mock(MessageSourceResolvable.class);
        when(resolvable.getDefaultMessage()).thenReturn(null);
        when(pvr.getMethodParameter()).thenReturn(mp);
        when(pvr.getResolvableErrors()).thenReturn(List.of(resolvable));
        when(hmve.getAllValidationResults()).thenReturn(List.of(pvr));

        ResponseEntity<ApiResponse<Void>> hmveRes = handler.handleConstraintViolation(hmve, null);
        assertThat(hmveRes.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(hmveRes.getBody().getErrors()).hasSize(1);
        assertThat(hmveRes.getBody().getErrors().get(0).getField()).isEqualTo("parameter");
        assertThat(hmveRes.getBody().getErrors().get(0).getReason()).isEqualTo("Giá trị không hợp lệ");
        assertThat(hmveRes.getBody().getTraceId()).isNotBlank();
    }
}
