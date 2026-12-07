package ca.jackofalltrades.common.api;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;

/**
 * Whole UTC days, {@code [start, end)}: the period a summary covers. Either the dates the
 * Analytics filter chose (both included), or this calendar month when none were given.
 *
 * @param chosen false for the this-month default, so callers can keep comparing it with all of
 *     last month rather than with the same number of days
 */
public record UtcPeriod(Instant start, Instant end, boolean chosen) {

    /** The Analytics filters' limit: a longer period is a typo. */
    public static final int MAX_YEARS = 100;

    /**
     * {@code from} to {@code to}, both included, or the calendar month of {@code today} up to the
     * end of today when both are null, so records dated later don't count yet. 400, with the same
     * messages as the Analytics trends, unless both or neither are given, {@code from} is on or
     * before {@code to}, and the period is under {@link #MAX_YEARS}.
     */
    public static UtcPeriod chosenOrMonth(LocalDate today, LocalDate from, LocalDate to) {
        if (from == null && to == null) {
            LocalDate first = today.withDayOfMonth(1);
            return new UtcPeriod(startOf(first), startOf(today.plusDays(1)), false);
        }
        if (from == null || to == null) {
            throw new BadRequestException("Give both 'from' and 'to', or neither");
        }
        if (from.isAfter(to)) {
            throw new BadRequestException("'from' must be on or before 'to'");
        }
        if (!to.isBefore(from.plusYears(MAX_YEARS))) {
            throw new BadRequestException("The period must be shorter than " + MAX_YEARS + " years");
        }
        return new UtcPeriod(startOf(from), startOf(to.plusDays(1)), true);
    }

    /**
     * What to compare with: the same number of days just before a chosen period, or all of last
     * month before this month.
     */
    public UtcPeriod previous() {
        if (!chosen) {
            LocalDate first = LocalDate.ofInstant(start, ZoneOffset.UTC);
            return new UtcPeriod(startOf(first.minusMonths(1)), start, false);
        }
        long days = ChronoUnit.DAYS.between(start, end);
        return new UtcPeriod(start.minus(days, ChronoUnit.DAYS), start, true);
    }

    private static Instant startOf(LocalDate day) {
        return day.atStartOfDay(ZoneOffset.UTC).toInstant();
    }
}
