package com.facebookmini.common.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CommonWebMvcConfigTest {

    @Test
    @DisplayName("validateInternalSecret throws IllegalStateException when secret is blank and enabled is true")
    void validateInternalSecret_shouldThrowException_whenSecretIsBlankAndEnabled() {
        CommonWebMvcConfig config = new CommonWebMvcConfig();
        ReflectionTestUtils.setField(config, "internalSecret", "");
        ReflectionTestUtils.setField(config, "internalSecretEnabled", true);

        assertThatThrownBy(config::validateInternalSecret)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("INTERNAL_GATEWAY_SECRET");
    }

    @Test
    @DisplayName("validateInternalSecret throws IllegalStateException when secret is null and enabled is true")
    void validateInternalSecret_shouldThrowException_whenSecretIsNullAndEnabled() {
        CommonWebMvcConfig config = new CommonWebMvcConfig();
        ReflectionTestUtils.setField(config, "internalSecret", null);
        ReflectionTestUtils.setField(config, "internalSecretEnabled", true);

        assertThatThrownBy(config::validateInternalSecret)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("INTERNAL_GATEWAY_SECRET");
    }

    @Test
    @DisplayName("validateInternalSecret succeeds when secret is configured and enabled is true")
    void validateInternalSecret_shouldPass_whenSecretIsConfiguredAndEnabled() {
        CommonWebMvcConfig config = new CommonWebMvcConfig();
        ReflectionTestUtils.setField(config, "internalSecret", "super-secret-key");
        ReflectionTestUtils.setField(config, "internalSecretEnabled", true);

        assertThatCode(config::validateInternalSecret).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("validateInternalSecret succeeds when enabled is false even if secret is blank")
    void validateInternalSecret_shouldPass_whenSecretIsDisabled() {
        CommonWebMvcConfig config = new CommonWebMvcConfig();
        ReflectionTestUtils.setField(config, "internalSecret", "");
        ReflectionTestUtils.setField(config, "internalSecretEnabled", false);

        assertThatCode(config::validateInternalSecret).doesNotThrowAnyException();
    }
}
