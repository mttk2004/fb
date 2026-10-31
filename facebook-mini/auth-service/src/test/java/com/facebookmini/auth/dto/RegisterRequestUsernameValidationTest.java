package com.facebookmini.auth.dto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class RegisterRequestUsernameValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    @DisplayName("RegisterRequest accepts username between 4 and 50 characters")
    void testUsername_validLengths() {
        // 4 chars
        RegisterRequest minLength = new RegisterRequest("john", "john@example.com", "Password123", "John Doe");
        assertTrue(validator.validate(minLength).isEmpty());

        // 25 chars (previously exceeded 20 chars limit)
        String username25 = "a".repeat(25);
        RegisterRequest len25 = new RegisterRequest(username25, "john@example.com", "Password123", "John Doe");
        assertTrue(validator.validate(len25).isEmpty());

        // 50 chars (max allowed length)
        String username50 = "b".repeat(50);
        RegisterRequest maxLen = new RegisterRequest(username50, "john@example.com", "Password123", "John Doe");
        assertTrue(validator.validate(maxLen).isEmpty());
    }

    @Test
    @DisplayName("RegisterRequest rejects username shorter than 4 characters")
    void testUsername_tooShort() {
        RegisterRequest tooShort = new RegisterRequest("abc", "john@example.com", "Password123", "John Doe");
        Set<ConstraintViolation<RegisterRequest>> violations = validator.validate(tooShort);
        assertFalse(violations.isEmpty());
        assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().equals("username")));
    }

    @Test
    @DisplayName("RegisterRequest rejects username longer than 50 characters")
    void testUsername_tooLong() {
        String username51 = "a".repeat(51);
        RegisterRequest tooLong = new RegisterRequest(username51, "john@example.com", "Password123", "John Doe");
        Set<ConstraintViolation<RegisterRequest>> violations = validator.validate(tooLong);
        assertFalse(violations.isEmpty());
        assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().equals("username")));
    }

    @Test
    @DisplayName("RegisterRequest rejects username containing special characters other than underscore")
    void testUsername_invalidCharacters() {
        RegisterRequest withSpace = new RegisterRequest("john doe", "john@example.com", "Password123", "John Doe");
        assertFalse(validator.validate(withSpace).isEmpty());

        RegisterRequest withDash = new RegisterRequest("john-doe", "john@example.com", "Password123", "John Doe");
        assertFalse(validator.validate(withDash).isEmpty());

        RegisterRequest withAt = new RegisterRequest("john@doe", "john@example.com", "Password123", "John Doe");
        assertFalse(validator.validate(withAt).isEmpty());
    }
}
