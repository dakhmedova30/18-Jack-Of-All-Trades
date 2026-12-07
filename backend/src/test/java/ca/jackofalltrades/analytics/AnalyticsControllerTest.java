package ca.jackofalltrades.analytics;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ca.jackofalltrades.PostgresTestBase;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Contract §6: GET /api/analytics/summary and /inventory. Dates are relative to the real clock;
 * "now" always falls in the last bucket, and the other dates stay well clear of bucket edges.
 */
class AnalyticsControllerTest extends PostgresTestBase {

    @Autowired
    private JdbcClient jdbcClient;

    /** A sale with one line of {@code totalCents}, tagged {@code tags} (first tag counts). */
    private void insertSale(int businessId, Instant soldAt, long totalCents, String... tags) {
        int saleId = jdbcClient.sql("""
                        INSERT INTO sales (business_id, sold_at, channel_id, tags)
                        VALUES (:b, :at, (SELECT MIN(id) FROM channels WHERE business_id = :b), :tags) RETURNING id
                        """)
                .param("b", businessId).param("at", OffsetDateTime.ofInstant(soldAt, ZoneOffset.UTC)).param("tags", tags)
                .query(Integer.class).single();
        jdbcClient.sql("""
                        INSERT INTO sale_items (sale_id, item_name, quantity, unit_price_cents, total_cents)
                        VALUES (:sale, 'Thing', 1, :total, :total)
                        """)
                .param("sale", saleId).param("total", totalCents).update();
    }

    private int channelId(int businessId, String name) {
        return jdbcClient.sql("SELECT id FROM channels WHERE business_id = :b AND name = :n")
                .param("b", businessId).param("n", name).query(Integer.class).single();
    }

    /** Moves the business's latest sale into the named channel (insertSale uses the first channel). */
    private void moveLastSaleTo(int businessId, String channel) {
        jdbcClient.sql("""
                        UPDATE sales SET channel_id = :channel
                        WHERE id = (SELECT MAX(id) FROM sales WHERE business_id = :b)
                        """)
                .param("b", businessId).param("channel", channelId(businessId, channel)).update();
    }

    private void insertExpense(int businessId, Instant incurredAt, long totalCents, String... tags) {
        int expenseId = jdbcClient.sql("""
                        INSERT INTO expenses (business_id, incurred_at, tags) VALUES (:b, :at, :tags) RETURNING id
                        """)
                .param("b", businessId).param("at", OffsetDateTime.ofInstant(incurredAt, ZoneOffset.UTC))
                .param("tags", tags)
                .query(Integer.class).single();
        jdbcClient.sql("""
                        INSERT INTO expense_items (expense_id, item_name, quantity, unit_cost_cents, total_cents)
                        VALUES (:expense, 'Cost', 1, :total, :total)
                        """)
                .param("expense", expenseId).param("total", totalCents).update();
    }

    private void insertItem(int businessId, int quantity, String... tags) {
        jdbcClient.sql("""
                        INSERT INTO items (business_id, name, quantity, unit_price_cents, tags)
                        VALUES (:b, 'Item', :quantity, 100, :tags)
                        """)
                .param("b", businessId).param("quantity", quantity).param("tags", tags).update();
    }

    @Test
    void requiresLogin() throws Exception {
        mockMvc.perform(get("/api/analytics/summary")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/analytics/inventory")).andExpect(status().isUnauthorized());
    }

    @Test
    void invalidRangeIsAValidationError() throws Exception {
        Cookie cookie = registerAndLogin();

        mockMvc.perform(get("/api/analytics/summary?range=decade").cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.details[0].field").value("range"));
    }

    @Test
    void noDataStillHasBucketsButNoSeries() throws Exception {
        Cookie cookie = registerAndLogin();

        mockMvc.perform(get("/api/analytics/summary").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.range").value("12months"))
                .andExpect(jsonPath("$.granularity").value("month"))
                .andExpect(jsonPath("$.buckets", hasSize(12)))
                .andExpect(jsonPath("$.bucketLabels", hasSize(12)))
                .andExpect(jsonPath("$.totalRevenueCents").value(0))
                .andExpect(jsonPath("$.totalExpensesCents").value(0))
                .andExpect(jsonPath("$.netProfitCents").value(0))
                .andExpect(jsonPath("$.revenueSeries").isEmpty())
                .andExpect(jsonPath("$.expenseSeries").isEmpty())
                .andExpect(jsonPath("$.salesByTag").isEmpty())
                .andExpect(jsonPath("$.expensesByTag").isEmpty());
        mockMvc.perform(get("/api/analytics/summary?range=week").cookie(cookie))
                .andExpect(jsonPath("$.granularity").value("day"))
                .andExpect(jsonPath("$.buckets", hasSize(7)));
    }

    @Test
    void groupsByFirstTagIntoTopThreePlusOther() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        Instant now = Instant.now();
        insertSale(business, now, 400, "print", "ignored-second-tag");
        insertSale(business, now, 300, "keychain");
        insertSale(business, now, 200, "sticker");
        insertSale(business, now, 100, "pin");
        insertSale(business, now, 50);                       // untagged
        insertExpense(business, now, 1000, "supplies");
        insertExpense(business, now, 200);

        mockMvc.perform(get("/api/analytics/summary").cookie(cookie))
                .andExpect(jsonPath("$.totalRevenueCents").value(1050))
                .andExpect(jsonPath("$.totalExpensesCents").value(1200))
                .andExpect(jsonPath("$.netProfitCents").value(-150))
                .andExpect(jsonPath("$.revenueSeries[*].label", contains("print", "keychain", "sticker", "Other")))
                .andExpect(jsonPath("$.revenueSeries[0].values", hasSize(12)))
                .andExpect(jsonPath("$.revenueSeries[0].values[11]").value(400))
                .andExpect(jsonPath("$.revenueSeries[3].values[11]").value(150))   // pin + Untagged
                .andExpect(jsonPath("$.expenseSeries[*].label", contains("supplies", "Untagged")))
                .andExpect(jsonPath("$.salesByTag[*].label", contains("print", "keychain", "sticker", "Other")))
                .andExpect(jsonPath("$.salesByTag[*].valueCents", contains(400, 300, 200, 150)))
                .andExpect(jsonPath("$.expensesByTag[*].label", contains("supplies", "Untagged")))
                .andExpect(jsonPath("$.expensesByTag[*].valueCents", contains(1000, 200)));
    }

    @Test
    void onlyThisBusinessWithinTheWindowCounts() throws Exception {
        Cookie mine = registerAndLogin();
        Cookie theirs = registerAndLogin();
        int business = businessId(mine);
        Instant now = Instant.now();
        Instant windowStart = AnalyticsWindow.forRange("12months", now).start();
        insertSale(business, now, 100, "print");
        insertSale(business, windowStart.minus(Duration.ofDays(1)), 5000, "old");       // before the window
        insertSale(business, now.plus(Duration.ofDays(1)), 70, "future");              // after today
        insertSale(businessId(theirs), now, 9999, "theirs");

        mockMvc.perform(get("/api/analytics/summary").cookie(mine))
                .andExpect(jsonPath("$.totalRevenueCents").value(100))
                .andExpect(jsonPath("$.revenueSeries[*].label", contains("print")))
                .andExpect(jsonPath("$.salesByTag[*].label", contains("print")));
    }

    @Test
    void periodCountsOnlyRecordsFromTheStartOfFromToTheEndOfTo() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        insertSale(business, Instant.parse("2026-09-30T23:59:59Z"), 1, "print");       // the day before
        insertSale(business, Instant.parse("2026-10-01T00:00:00Z"), 100, "print");
        insertSale(business, Instant.parse("2026-10-31T23:59:59Z"), 20, "print");
        insertSale(business, Instant.parse("2026-11-01T00:00:00Z"), 1000, "print");    // the day after
        insertExpense(business, Instant.parse("2026-10-15T12:00:00Z"), 30, "supplies");
        insertExpense(business, Instant.parse("2026-11-01T00:00:00Z"), 5000, "supplies");

        mockMvc.perform(get("/api/analytics/summary?from=2026-10-01&to=2026-10-31").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.range").value("custom"))
                .andExpect(jsonPath("$.granularity").value("day"))
                .andExpect(jsonPath("$.buckets", hasSize(31)))
                .andExpect(jsonPath("$.bucketLabels[0]").value("Oct 1"))
                .andExpect(jsonPath("$.totalRevenueCents").value(120))
                .andExpect(jsonPath("$.totalExpensesCents").value(30))
                .andExpect(jsonPath("$.netProfitCents").value(90))
                .andExpect(jsonPath("$.revenueSeries[0].values[0]").value(100))
                .andExpect(jsonPath("$.revenueSeries[0].values[30]").value(20))
                .andExpect(jsonPath("$.expenseSeries[0].values[14]").value(30));
    }

    /**
     * One cost from each page besides Expenses, for {@code business}: an Online Shop expense
     * (10 on Oct 5, tagged "fees"), a commission expense (20 on Oct 10) and a miscellaneous one
     * (40 on Oct 12), both untagged, and a market from Oct 20 with an 80 table fee and 160 of
     * extra expenses, tagged "fair". Also two markets whose fees are never paid: one that rejected
     * the business and one it isn't going to.
     */
    private void insertCostsFromEveryOtherPage(int business) {
        jdbcClient.sql("""
                        INSERT INTO online_expenses (business_id, spent_on, amount_cents, tags)
                        VALUES (:b, DATE '2026-10-05', 10, '{fees}');
                        INSERT INTO commissions (business_id, name, deadline)
                        VALUES (:b, 'Portrait', DATE '2026-12-01');
                        INSERT INTO commission_expenses (business_id, commission_id, spent_on, amount_cents)
                        VALUES (:b, (SELECT MAX(id) FROM commissions WHERE business_id = :b), DATE '2026-10-10', 20);
                        INSERT INTO miscellaneous_records (business_id, name) VALUES (:b, 'Clear-out');
                        INSERT INTO misc_expenses (business_id, misc_id, spent_on, amount_cents)
                        VALUES (:b, (SELECT MAX(id) FROM miscellaneous_records WHERE business_id = :b),
                                DATE '2026-10-12', 40);
                        INSERT INTO markets (business_id, name, start_date, end_date, table_fee_cents,
                                             extra_expenses_cents, currency, tags)
                        VALUES (:b, 'Fair', DATE '2026-10-20', DATE '2026-10-21', 80, 160, 'CAD', '{fair}');
                        INSERT INTO markets (business_id, name, start_date, end_date, table_fee_cents,
                                             extra_expenses_cents, currency, status, going, tags)
                        VALUES (:b, 'Rejected', DATE '2026-10-25', DATE '2026-10-25', 1000, 1000, 'CAD',
                                'REJECTED', 'PENDING', '{skipped}'),
                               (:b, 'Not going', DATE '2026-10-26', DATE '2026-10-26', 1000, 1000, 'CAD',
                                'ACCEPTED', 'NO', '{skipped}');
                        """)
                .param("b", business).update();
    }

    @Test
    void anUpcomingMarketsFeesDontCountUntilItStarts() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        jdbcClient.sql("""
                        INSERT INTO markets (business_id, name, start_date, end_date, table_fee_cents,
                                             extra_expenses_cents, currency)
                        VALUES (:b, 'Today', :today, :today, 50, 0, 'CAD'),
                               (:b, 'Tomorrow', :tomorrow, :tomorrow, 7000, 0, 'CAD')
                        """)
                .param("b", business)
                .param("today", today)
                .param("tomorrow", today.plusDays(1))
                .update();

        for (String range : List.of("week", "month", "ytd", "12months")) {
            mockMvc.perform(get("/api/analytics/summary?range=" + range).cookie(cookie))
                    .andExpect(jsonPath("$.totalExpensesCents").value(50));
        }
    }

    @Test
    void expensesFromEveryPageCount() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        insertExpense(business, Instant.parse("2026-10-15T12:00:00Z"), 5, "supplies");
        insertCostsFromEveryOtherPage(business);
        insertCostsFromEveryOtherPage(businessId(registerAndLogin()));

        mockMvc.perform(get("/api/analytics/summary?from=2026-10-01&to=2026-10-31").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalExpensesCents").value(315))
                .andExpect(jsonPath("$.netProfitCents").value(-315))
                .andExpect(jsonPath("$.expensesByTag[*].label", contains("fair", "Untagged", "fees", "supplies")))
                .andExpect(jsonPath("$.expensesByTag[*].valueCents", contains(240, 60, 10, 5)))
                // The market's costs fall on its first day, Oct 20.
                .andExpect(jsonPath("$.expenseSeries[0].label").value("fair"))
                .andExpect(jsonPath("$.expenseSeries[0].values[19]").value(240));
        mockMvc.perform(get("/api/analytics/expense-tags").cookie(cookie))
                .andExpect(jsonPath("$", contains("fair", "fees", "supplies", "Untagged")));
        mockMvc.perform(get("/api/analytics/date-range").cookie(cookie))
                .andExpect(jsonPath("$.firstDate").value("2026-10-05"))
                .andExpect(jsonPath("$.lastDate").value("2026-10-20"));
    }

    @Test
    void periodOverAMonthGroupsByWeek() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        insertSale(business, Instant.parse("2026-10-01T10:00:00Z"), 100, "print");     // Thu: week of Mon Sep 28
        insertSale(business, Instant.parse("2026-10-04T10:00:00Z"), 50, "print");      // Sun: same week
        insertSale(business, Instant.parse("2026-10-05T10:00:00Z"), 7, "print");       // Mon: the next week

        mockMvc.perform(get("/api/analytics/summary?from=2026-10-01&to=2026-11-01").cookie(cookie))
                .andExpect(jsonPath("$.granularity").value("week"))
                .andExpect(jsonPath("$.buckets", contains("2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26")))
                .andExpect(jsonPath("$.revenueSeries[0].values", contains(150, 7, 0, 0, 0)));
    }

    @Test
    void periodMustHaveBothEndsInOrder() throws Exception {
        Cookie cookie = registerAndLogin();

        mockMvc.perform(get("/api/analytics/summary?from=2026-10-01").cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("Give both 'from' and 'to', or neither"));
        mockMvc.perform(get("/api/analytics/summary?from=2026-10-02&to=2026-10-01").cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("'from' must be on or before 'to'"));
        mockMvc.perform(get("/api/analytics/summary?from=2026-10-01&to=2126-10-01").cookie(cookie))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/analytics/summary?from=yesterday&to=2026-10-01").cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("Invalid value for 'from'"));
    }

    @Test
    void revenueByChannelListsEveryChannelWithRevenueLargestFirst() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        insertSale(business, Instant.parse("2026-10-02T12:00:00Z"), 100, "print");
        moveLastSaleTo(business, "Online");
        insertSale(business, Instant.parse("2026-10-03T12:00:00Z"), 250, "print");
        moveLastSaleTo(business, "Online");
        insertSale(business, Instant.parse("2026-10-04T12:00:00Z"), 300, "mug");
        moveLastSaleTo(business, "In person");
        insertSale(business, Instant.parse("2026-11-02T12:00:00Z"), 9000, "print");  // after the period
        moveLastSaleTo(business, "Commission");

        mockMvc.perform(get("/api/analytics/summary?from=2026-10-01&to=2026-10-31").cookie(cookie))
                .andExpect(jsonPath("$.revenueByChannel[*].label", contains("Online", "In person")))
                .andExpect(jsonPath("$.revenueByChannel[*].valueCents", contains(350, 300)));
    }

    @Test
    void expensesByTagListsEveryFirstTagLargestFirst() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        // Five tags, more than the expense series keeps (top 3 + "Other"): this list keeps them all.
        insertExpense(business, Instant.parse("2026-10-02T12:00:00Z"), 100, "rent", "ignored-second-tag");
        insertExpense(business, Instant.parse("2026-10-03T12:00:00Z"), 250, "rent");
        insertExpense(business, Instant.parse("2026-10-04T12:00:00Z"), 300, "supplies");
        insertExpense(business, Instant.parse("2026-10-05T12:00:00Z"), 80, "shipping");
        insertExpense(business, Instant.parse("2026-10-06T12:00:00Z"), 80, "fees");
        insertExpense(business, Instant.parse("2026-10-07T12:00:00Z"), 20);                // untagged
        insertExpense(business, Instant.parse("2026-11-02T12:00:00Z"), 9000, "rent");      // after the period
        // A channel narrows revenue only, so it doesn't change the expense list.
        insertSale(business, Instant.parse("2026-10-02T12:00:00Z"), 100, "print");
        moveLastSaleTo(business, "Online");

        mockMvc.perform(get("/api/analytics/summary?from=2026-10-01&to=2026-10-31&channelId="
                        + channelId(business, "In person")).cookie(cookie))
                .andExpect(jsonPath("$.expensesByTag[*].label",
                        contains("rent", "supplies", "fees", "shipping", "Untagged")))
                .andExpect(jsonPath("$.expensesByTag[*].valueCents", contains(350, 300, 80, 80, 20)));
    }

    @Test
    void channelNarrowsRevenueButNotExpenses() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        insertSale(business, Instant.parse("2026-10-02T12:00:00Z"), 100, "print");
        moveLastSaleTo(business, "Online");
        insertSale(business, Instant.parse("2026-10-03T12:00:00Z"), 300, "mug");
        moveLastSaleTo(business, "In person");
        insertExpense(business, Instant.parse("2026-10-04T12:00:00Z"), 50, "supplies");

        mockMvc.perform(get("/api/analytics/summary?from=2026-10-01&to=2026-10-31&channelId="
                        + channelId(business, "Online")).cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRevenueCents").value(100))
                .andExpect(jsonPath("$.revenueSeries[*].label", contains("print")))
                .andExpect(jsonPath("$.salesByTag[*].label", contains("print")))
                .andExpect(jsonPath("$.revenueByChannel[*].label", contains("Online")))
                .andExpect(jsonPath("$.totalExpensesCents").value(50))
                .andExpect(jsonPath("$.expenseSeries[*].label", contains("supplies")));
        // The fixed ranges take a channel too.
        mockMvc.perform(get("/api/analytics/summary?range=12months&channelId="
                        + channelId(business, "In person")).cookie(cookie))
                .andExpect(jsonPath("$.revenueByChannel[*].label", contains("In person")));
    }

    @Test
    void anotherBusinesssChannelHasNoRevenue() throws Exception {
        Cookie mine = registerAndLogin();
        Cookie theirs = registerAndLogin();
        int myBusiness = businessId(mine);
        insertSale(myBusiness, Instant.parse("2026-10-02T12:00:00Z"), 100, "print");

        mockMvc.perform(get("/api/analytics/summary?from=2026-10-01&to=2026-10-31&channelId="
                        + channelId(businessId(theirs), "Online")).cookie(mine))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRevenueCents").value(0))
                .andExpect(jsonPath("$.revenueByChannel").isEmpty());
    }

    @Test
    void invalidChannelIdIs400() throws Exception {
        Cookie cookie = registerAndLogin();

        mockMvc.perform(get("/api/analytics/summary?channelId=0").cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.details[0].field").value("channelId"));
        mockMvc.perform(get("/api/analytics/summary?channelId=online").cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("Invalid value for 'channelId'"));
    }

    @Test
    void dateRangeIsTheFirstAndLastDayWithASaleOrExpense() throws Exception {
        Cookie mine = registerAndLogin();
        Cookie theirs = registerAndLogin();
        String today = LocalDate.now(ZoneOffset.UTC).toString();

        mockMvc.perform(get("/api/analytics/date-range").cookie(mine))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.firstDate").value(nullValue()))
                .andExpect(jsonPath("$.lastDate").value(nullValue()))
                .andExpect(jsonPath("$.today").value(today));

        int business = businessId(mine);
        insertExpense(business, Instant.parse("2025-03-04T23:30:00Z"), 10, "rent");
        insertSale(business, Instant.parse("2025-06-01T09:00:00Z"), 10, "print");
        insertSale(business, Instant.parse("2026-02-10T00:15:00Z"), 10, "print");
        insertSale(businessId(theirs), Instant.parse("2020-01-01T00:00:00Z"), 10, "theirs");

        mockMvc.perform(get("/api/analytics/date-range").cookie(mine))
                .andExpect(jsonPath("$.firstDate").value("2025-03-04"))
                .andExpect(jsonPath("$.lastDate").value("2026-02-10"));
        mockMvc.perform(get("/api/analytics/date-range")).andExpect(status().isUnauthorized());
    }

    @Test
    void inventoryGroupsStockByFirstTagIntoTopSevenPlusOther() throws Exception {
        Cookie mine = registerAndLogin();
        Cookie theirs = registerAndLogin();
        int business = businessId(mine);
        for (int i = 1; i <= 8; i++) {
            insertItem(business, i * 10, "tag" + i);   // tag8 has the most stock, tag1 the least
        }
        insertItem(business, 5, "tag8");
        insertItem(business, 3);                       // untagged: smallest, folds into Other
        insertItem(businessId(theirs), 1000, "theirs");

        mockMvc.perform(get("/api/analytics/inventory").cookie(mine))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.byTag", hasSize(8)))
                .andExpect(jsonPath("$.byTag[0].label").value("tag8"))
                .andExpect(jsonPath("$.byTag[0].quantity").value(85))
                .andExpect(jsonPath("$.byTag[0].itemCount").value(2))
                .andExpect(jsonPath("$.byTag[*].label",
                        contains("tag8", "tag7", "tag6", "tag5", "tag4", "tag3", "tag2", "Other")))
                .andExpect(jsonPath("$.byTag[7].quantity").value(13))     // tag1 (10) + Untagged (3)
                .andExpect(jsonPath("$.byTag[7].itemCount").value(2))
                .andExpect(jsonPath("$.totalQuantity").value(368))
                .andExpect(jsonPath("$.totalItems").value(10));
    }

    @Test
    void emptyInventory() throws Exception {
        Cookie cookie = registerAndLogin();

        mockMvc.perform(get("/api/analytics/inventory").cookie(cookie))
                .andExpect(jsonPath("$.byTag").isEmpty())
                .andExpect(jsonPath("$.totalQuantity").value(0))
                .andExpect(jsonPath("$.totalItems").value(0));
    }
}
