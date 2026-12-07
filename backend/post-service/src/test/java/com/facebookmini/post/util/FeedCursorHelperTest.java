package com.facebookmini.post.util;

import com.facebookmini.post.dto.FeedCursor;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

class FeedCursorHelperTest {

    @Test
    @DisplayName("encode returns null when createdAt is null or id is null/blank")
    void encode_returnsNullOnInvalidInputs() {
        Instant now = Instant.parse("2026-12-01T10:15:30.123456Z");
        assertThat(FeedCursorHelper.encode(null, "123")).isNull();
        assertThat(FeedCursorHelper.encode(now, null)).isNull();
        assertThat(FeedCursorHelper.encode(now, "   ")).isNull();
    }

    @Test
    @DisplayName("encode and decode round-trip trims ID and preserves exact Instant precision")
    void encodeAndDecode_roundTripPreservesInstantAndTrimmedId() {
        Instant createdAt = Instant.parse("2026-12-01T10:15:30.123456789Z");
        String encoded = FeedCursorHelper.encode(createdAt, "  987654321012345  ");

        assertThat(encoded).isNotBlank().doesNotContain("=");

        FeedCursor decoded = FeedCursorHelper.decode("  " + encoded + "  ");
        assertThat(decoded).isNotNull();
        assertThat(decoded.createdAt()).isEqualTo(createdAt);
        assertThat(decoded.id()).isEqualTo("987654321012345");
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   ", "!!!not-base64!!!"})
    @DisplayName("decode returns null for null, blank, or malformed Base64 cursors")
    void decode_returnsNullForBlankOrInvalidBase64(String rawCursor) {
        assertThat(FeedCursorHelper.decode(rawCursor)).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "2026-12-01T10:15:30Z",
            "#post-123",
            "2026-12-01T10:15:30Z#",
            "not-an-iso-timestamp#post-123"
    })
    @DisplayName("decode returns null when delimiter is missing, at boundary, or timestamp is invalid")
    void decode_returnsNullForTamperedPayload(String payload) {
        String encoded = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        assertThat(FeedCursorHelper.decode(encoded)).isNull();
    }

    @Test
    @DisplayName("decode preserves remainder after first delimiter if ID contains '#'")
    void decode_preservesHashInsideId() {
        Instant createdAt = Instant.parse("2026-11-15T08:00:00Z");
        String encoded = FeedCursorHelper.encode(createdAt, "post#special#1");

        FeedCursor decoded = FeedCursorHelper.decode(encoded);
        assertThat(decoded).isNotNull();
        assertThat(decoded.createdAt()).isEqualTo(createdAt);
        assertThat(decoded.id()).isEqualTo("post#special#1");
    }
}
