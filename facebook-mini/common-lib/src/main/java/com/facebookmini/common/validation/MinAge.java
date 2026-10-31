package com.facebookmini.common.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Annotation xác thực độ tuổi tối thiểu dựa trên ngày sinh (LocalDate).
 * Mặc định cho phép giá trị null (để @NotNull phụ trách nếu bắt buộc).
 * Ngày sinh trong tương lai hoặc chưa đủ độ tuổi quy định sẽ không hợp lệ.
 */
@Documented
@Constraint(validatedBy = MinAgeValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface MinAge {

    int value() default 13;

    String message() default "Ngày sinh không hợp lệ (người dùng phải từ {value} tuổi trở lên)";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
