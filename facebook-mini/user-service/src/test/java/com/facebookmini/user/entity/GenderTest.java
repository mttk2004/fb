package com.facebookmini.user.entity;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class GenderTest {

    @Test
    @DisplayName("Gender fromString should parse valid case-insensitive values")
    void testFromString_valid() {
        assertEquals(Gender.MALE, Gender.fromString("MALE"));
        assertEquals(Gender.MALE, Gender.fromString("male"));
        assertEquals(Gender.FEMALE, Gender.fromString("Female"));
        assertEquals(Gender.FEMALE, Gender.fromString("female"));
        assertEquals(Gender.OTHER, Gender.fromString("other"));
        assertEquals(Gender.OTHER, Gender.fromString("OTHER"));
    }

    @Test
    @DisplayName("Gender fromString should return null for invalid, empty or null values")
    void testFromString_invalid() {
        assertNull(Gender.fromString(null));
        assertNull(Gender.fromString(""));
        assertNull(Gender.fromString("   "));
        assertNull(Gender.fromString("UNKNOWN"));
        assertNull(Gender.fromString("123"));
    }
}
