package ca.jackofalltrades.expenses;

import java.time.Instant;
import java.util.List;

/**
 * The {@code ExpenseMonthBreakdown} JSON in contract §5: the spending in this UTC month, or in the
 * chosen period, {@code [periodStart, periodEnd)}, from every page that records costs (see
 * {@link ExpenseQueries#ALL_EXPENSE_LINES}), split into restocks (lines linked to an item) and
 * running costs (everything else); the total of the period just before,
 * {@code [previousPeriodStart, periodStart)}, to compare with (all of last month for this month,
 * otherwise the same number of days); the period's largest expense (null with none); and the top
 * 5 restocked items by spend.
 */
public record ExpenseMonthBreakdown(
        Instant periodStart,
        Instant periodEnd,
        Instant previousPeriodStart,
        long restockCents,
        long runningCents,
        long totalCents,
        long previousTotalCents,
        LargestExpense largestExpense,
        List<TopRestockItem> topRestockItems) {

    public record TopRestockItem(Integer id, String name, long units, long spentCents) {}

    /**
     * One expense: the sum of its lines, in the account's currency. {@code id} is the record's id
     * on the page it was recorded on, so it is not always an Expenses-page id.
     */
    public record LargestExpense(Integer id, Instant incurredAt, String description, long totalCents) {}
}
