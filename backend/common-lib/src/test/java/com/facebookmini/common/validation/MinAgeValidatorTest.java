package com.facebookmini.common.validation;

import jakarta.validation.Payload;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.annotation.Annotation;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MinAgeValidatorTest {

    private MinAgeValidator validator;

    @BeforeEach
    void setUp() {
        validator = new MinAgeValidator();
        validator.initialize(createMinAgeAnnotation(13));
    }

    @Test
    @DisplayName("null dob should be valid (optional field)")
    void testNullDob() {
        assertTrue(validator.isValid(null, null));
    }

    @Test
    @DisplayName("Future dob should be invalid")
    void testFutureDob() {
        LocalDate tomorrow = LocalDate.now().plusDays(1);
        assertFalse(validator.isValid(tomorrow, null));
    }

    @Test
    @DisplayName("Today dob (0 years old) should be invalid for min age 13")
    void testTodayDob() {
        assertFalse(validator.isValid(LocalDate.now(), null));
    }

    @Test
    @DisplayName("Age below minimum (12 years old) should be invalid")
    void testUnderAge() {
        LocalDate dob12Years = LocalDate.now().minusYears(12);
        assertFalse(validator.isValid(dob12Years, null));
    }

    @Test
    @DisplayName("Exactly minimum age (13 years old) should be valid")
    void testExactMinAge() {
        LocalDate dob13Years = LocalDate.now().minusYears(13);
        assertTrue(validator.isValid(dob13Years, null));
    }

    @Test
    @DisplayName("Age above minimum (25 years old) should be valid")
    void testAboveMinAge() {
        LocalDate dob25Years = LocalDate.now().minusYears(25);
        assertTrue(validator.isValid(dob25Years, null));
    }

    @Test
    @DisplayName("Custom min age configuration (e.g. 18 years)")
    void testCustomMinAge() {
        MinAgeValidator customValidator = new MinAgeValidator();
        customValidator.initialize(createMinAgeAnnotation(18));

        LocalDate dob15Years = LocalDate.now().minusYears(15);
        assertFalse(customValidator.isValid(dob15Years, null));

        LocalDate dob18Years = LocalDate.now().minusYears(18);
        assertTrue(customValidator.isValid(dob18Years, null));
    }

    private MinAge createMinAgeAnnotation(int value) {
        return new MinAge() {
            @Override
            public Class<? extends Annotation> annotationType() {
                return MinAge.class;
            }

            @Override
            public int value() {
                return value;
            }

            @Override
            public String message() {
                return "Ngày sinh không hợp lệ (người dùng phải từ {value} tuổi trở lên)";
            }

            @Override
            public Class<?>[] groups() {
                return new Class<?>[0];
            }

            @Override
            @SuppressWarnings("unchecked")
            public Class<? extends Payload>[] payload() {
                return (Class<? extends Payload>[]) new Class<?>[0];
            }
        };
    }
}
