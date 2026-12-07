package ca.jackofalltrades.common.api;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;

/**
 * A record's date (a sale or expense) no later than a year from today (UTC), so a mistyped year
 * like 20262 is caught while a known upcoming cost can still be entered early. Takes a
 * {@code LocalDate} or an ISO-8601 timestamp string; {@code null} and unparsable strings are valid
 * here, left to {@code @NotNull} and {@link IsoOffsetDateTime}.
 */
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = AtMostAYearAhead.Validator.class)
public @interface AtMostAYearAhead {

    String message() default "Date can't be more than a year from today";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validator implements ConstraintValidator<AtMostAYearAhead, Object> {
        @Override
        public boolean isValid(Object value, ConstraintValidatorContext context) {
            LocalDate date = switch (value) {
                case LocalDate localDate -> localDate;
                case String text -> parse(text);
                case null, default -> null;
            };
            return date == null || !date.isAfter(LocalDate.now(ZoneOffset.UTC).plusYears(1));
        }

        private static LocalDate parse(String text) {
            try {
                return OffsetDateTime.parse(text).withOffsetSameInstant(ZoneOffset.UTC).toLocalDate();
            } catch (DateTimeParseException e) {
                return null;
            }
        }
    }
}
