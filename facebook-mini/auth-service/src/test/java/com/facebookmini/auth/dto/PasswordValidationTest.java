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

class PasswordValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    @DisplayName("RegisterRequest accepts valid password with >=8 chars and letters + numbers")
    void testRegisterRequest_validPassword() {
        RegisterRequest request = new RegisterRequest(
                "john_doe", "john@example.com", "Password123", "John Doe"
        );
        Set<ConstraintViolation<RegisterRequest>> violations = validator.validate(request);
        assertTrue(violations.isEmpty(), "Valid password should not produce violations");
    }

    @Test
    @DisplayName("RegisterRequest rejects password shorter than 8 chars")
    void testRegisterRequest_tooShortPassword() {
        RegisterRequest request = new RegisterRequest(
                "john_doe", "john@example.com", "Pass1", "John Doe"
        );
        Set<ConstraintViolation<RegisterRequest>> violations = validator.validate(request);
        assertFalse(violations.isEmpty());
        assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().equals("password")));
    }

    @Test
    @DisplayName("RegisterRequest rejects password with only letters or only numbers")
    void testRegisterRequest_missingLetterOrDigit() {
        RegisterRequest onlyLetters = new RegisterRequest(
                "john_doe", "john@example.com", "PasswordOnly", "John Doe"
        );
        assertFalse(validator.validate(onlyLetters).isEmpty());

        RegisterRequest onlyDigits = new RegisterRequest(
                "john_doe", "john@example.com", "12345678", "John Doe"
        );
        assertFalse(validator.validate(onlyDigits).isEmpty());
    }

    @Test
    @DisplayName("ResetPasswordRequest validates new password criteria")
    void testResetPasswordRequest_validation() {
        ResetPasswordRequest valid = new ResetPasswordRequest("john@example.com", "123456", "ValidPass1");
        assertTrue(validator.validate(valid).isEmpty());

        ResetPasswordRequest invalid = new ResetPasswordRequest("john@example.com", "123456", "weak");
        assertFalse(validator.validate(invalid).isEmpty());
    }

    @Test
    @DisplayName("ChangePasswordRequest validates new password criteria")
    void testChangePasswordRequest_validation() {
        ChangePasswordRequest valid = new ChangePasswordRequest("OldPass1", "NewValidPass1");
        assertTrue(validator.validate(valid).isEmpty());

        ChangePasswordRequest invalid = new ChangePasswordRequest("OldPass1", "weak");
        assertFalse(validator.validate(invalid).isEmpty());
    }
}
