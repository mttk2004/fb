package com.facebookmini.common.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {

    private static final String BASE64_SECRET = "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970";

    @Test
    @DisplayName("init with valid base64 secret key succeeds and generates token")
    void testInit_success() {
        JwtService jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "secretKey", BASE64_SECRET);
        ReflectionTestUtils.setField(jwtService, "accessTokenExpiration", 900000L);
        ReflectionTestUtils.setField(jwtService, "refreshTokenExpiration", 604800000L);

        assertDoesNotThrow(jwtService::init);

        String token = jwtService.generateToken("user-1", "john_doe");
        assertNotNull(token);
        assertEquals("user-1", jwtService.extractUserId(token));
        assertEquals("john_doe", jwtService.extractAllClaims(token).get("username", String.class));
    }

    @Test
    @DisplayName("init with blank or null secret key does not throw exception")
    void testInit_blankSecretKey() {
        JwtService jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "secretKey", "");
        assertDoesNotThrow(jwtService::init);

        ReflectionTestUtils.setField(jwtService, "secretKey", null);
        assertDoesNotThrow(jwtService::init);
    }
}
