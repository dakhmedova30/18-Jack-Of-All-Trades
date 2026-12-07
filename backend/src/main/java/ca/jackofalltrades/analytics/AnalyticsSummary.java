package ca.jackofalltrades.analytics;

import java.util.List;

/**
 * The {@code GET /api/analytics/summary} JSON (contract §6). Totals cover the "Show by" range up
 * to today, or the chosen period ({@code range} "custom"). Each series' values line up with {@code buckets}; {@code granularity}
 * is "day", "week" or "month". {@code revenueByChannel} lists every channel with revenue, and
 * {@code expensesByTag} every expense first tag ("Untagged" if none), each largest first.
 */
public record AnalyticsSummary(
        String range,
        String granularity,
        List<String> buckets,
        List<String> bucketLabels,
        long totalRevenueCents,
        long totalExpensesCents,
        long netProfitCents,
        List<TagSeries> revenueSeries,
        List<TagSeries> expenseSeries,
        List<TagTotal> salesByTag,
        List<TagTotal> revenueByChannel,
        List<TagTotal> expensesByTag) {

    public record TagSeries(String label, List<Long> values) {}

    public record TagTotal(String label, long valueCents) {}
}
