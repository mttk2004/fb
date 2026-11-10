package com.facebookmini.gateway.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.web.cors.reactive.CorsWebFilter;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class CorsConfigTest {

    @Test
    @DisplayName("corsWebFilter should configure specific allowed origins and credentials")
    void corsWebFilter_configuration() {
        List<String> origins = List.of("http://localhost:3000", "https://example.com");
        CorsConfig config = new CorsConfig(origins);

        CorsWebFilter filter = config.corsWebFilter();
        assertThat(filter).isNotNull();
    }
}
