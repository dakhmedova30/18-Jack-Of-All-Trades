package ca.jackofalltrades.expenses;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ca.jackofalltrades.PostgresTestBase;
import jakarta.servlet.http.Cookie;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Contract §5: GET /api/expenses/month-breakdown for the current UTC month. Uses the real clock,
 * so a run that crosses midnight at the end of a month could see the wrong month.
 */
class ExpenseMonthBreakdownTest extends PostgresTestBase {

    private static final OffsetDateTime MONTH_START =
            LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1).atStartOfDay().atOffset(ZoneOffset.UTC);

    @Autowired
    private JdbcClient jdbcClient;

    private int insertItem(int businessId, String name) {
        return jdbcClient.sql("INSERT INTO items (business_id, name) VALUES (:b, :name) RETURNING id")
                .param("b", businessId).param("name", name)
                .query(Integer.class).single();
    }

    /** Inserts an expense with one line; {@code itemId} null makes it a running cost. Returns its id. */
    private int insertExpense(int businessId, OffsetDateTime incurredAt, Integer itemId, int quantity,
            int totalCents) {
        int expenseId = jdbcClient.sql("INSERT INTO expenses (business_id, incurred_at) VALUES (:b, :at) RETURNING id")
                .param("b", businessId).param("at", incurredAt)
                .query(Integer.class).single();
        jdbcClient.sql("""
                        INSERT INTO expense_items (expense_id, item_id, item_name, quantity, unit_cost_cents, total_cents)
                        VALUES (:expense, :item, 'Line', :quantity, 0, :total)
                        """)
                .param("expense", expenseId).param("item", itemId)
                .param("quantity", quantity).param("total", totalCents)
                .update();
        return expenseId;
    }

    @Test
    void requiresLogin() throws Exception {
        mockMvc.perform(get("/api/expenses/month-breakdown")).andExpect(status().isUnauthorized());
    }

    @Test
    void noExpensesGivesZeros() throws Exception {
        Cookie cookie = registerAndLogin();

        mockMvc.perform(get("/api/expenses/month-breakdown").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.periodStart").value(MONTH_START.toInstant().toString()))
                .andExpect(jsonPath("$.periodEnd").value(LocalDate.now(ZoneOffset.UTC).plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().toString()))
                .andExpect(jsonPath("$.previousPeriodStart").value(MONTH_START.minusMonths(1).toInstant().toString()))
                .andExpect(jsonPath("$.restockCents").value(0))
                .andExpect(jsonPath("$.runningCents").value(0))
                .andExpect(jsonPath("$.totalCents").value(0))
                .andExpect(jsonPath("$.previousTotalCents").value(0))
                .andExpect(jsonPath("$.largestExpense").value(nullValue()))
                .andExpect(jsonPath("$.topRestockItems").isEmpty());
    }

    @Test
    void comparesWithAllOfLastMonthAndFindsTheLargestExpense() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        OffsetDateTime lastMonth = MONTH_START.minusMonths(1);
        insertExpense(business, lastMonth, null, 1, 3000);                      // last month's first moment
        insertExpense(business, MONTH_START.minusSeconds(1), null, 1, 1000);    // and its last
        insertExpense(business, lastMonth.minusSeconds(1), null, 1, 9999);      // two months back
        insertExpense(business, MONTH_START.plusMinutes(1), null, 1, 2500);
        int largest = insertExpense(business, MONTH_START.plusMinutes(2), null, 1, 2500);   // ties: the later
        jdbcClient.sql("UPDATE expenses SET description = 'Market stall fee' WHERE id = :id")
                .param("id", largest).update();

        mockMvc.perform(get("/api/expenses/month-breakdown").cookie(cookie))
                .andExpect(jsonPath("$.totalCents").value(5000))
                .andExpect(jsonPath("$.previousTotalCents").value(4000))
                .andExpect(jsonPath("$.largestExpense.id").value(largest))
                .andExpect(jsonPath("$.largestExpense.totalCents").value(2500))
                .andExpect(jsonPath("$.largestExpense.description").value("Market stall fee"))
                .andExpect(jsonPath("$.largestExpense.incurredAt")
                        .value(MONTH_START.plusMinutes(2).toInstant().toString()));
    }

    @Test
    void aChosenPeriodComparesWithTheSameNumberOfDaysBefore() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        // Sep 1 to Nov 30 is 91 days, so the period before it is Jun 2 to Aug 31.
        OffsetDateTime jun2 = OffsetDateTime.parse("2025-06-02T00:00:00Z");
        OffsetDateTime sep1 = OffsetDateTime.parse("2025-09-01T00:00:00Z");
        OffsetDateTime dec1 = OffsetDateTime.parse("2025-12-01T00:00:00Z");
        insertExpense(business, jun2, null, 1, 700);                     // the period before: first moment
        insertExpense(business, sep1.minusSeconds(1), null, 1, 300);     // and last
        insertExpense(business, jun2.minusSeconds(1), null, 1, 9999);    // Jun 1: before both
        int clay = insertItem(business, "Clay");
        insertExpense(business, sep1, clay, 4, 2000);                    // a restock on Sep 1
        int largest = insertExpense(business, dec1.minusSeconds(1), null, 1, 2500);   // Nov 30
        insertExpense(business, dec1, null, 1, 9999);                    // Dec 1: after

        mockMvc.perform(get("/api/expenses/month-breakdown").param("from", "2025-09-01").param("to", "2025-11-30")
                        .cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.periodStart").value(sep1.toInstant().toString()))
                .andExpect(jsonPath("$.periodEnd").value(dec1.toInstant().toString()))
                .andExpect(jsonPath("$.previousPeriodStart").value(jun2.toInstant().toString()))
                .andExpect(jsonPath("$.restockCents").value(2000))
                .andExpect(jsonPath("$.runningCents").value(2500))
                .andExpect(jsonPath("$.totalCents").value(4500))
                .andExpect(jsonPath("$.previousTotalCents").value(1000))
                .andExpect(jsonPath("$.largestExpense.id").value(largest))
                .andExpect(jsonPath("$.topRestockItems[*].name", contains("Clay")))
                .andExpect(jsonPath("$.topRestockItems[0].units").value(4));
    }

    @Test
    void costsFromEveryPageAreRunningCosts() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        int clay = insertItem(business, "Clay");
        insertExpense(business, OffsetDateTime.parse("2025-10-03T12:00:00Z"), clay, 2, 50);
        jdbcClient.sql("""
                        INSERT INTO online_expenses (business_id, spent_on, amount_cents)
                        VALUES (:b, DATE '2025-09-20', 7), (:b, DATE '2025-10-05', 10);
                        INSERT INTO commission_expenses (business_id, spent_on, amount_cents)
                        VALUES (:b, DATE '2025-10-10', 20);
                        INSERT INTO misc_expenses (business_id, spent_on, amount_cents)
                        VALUES (:b, DATE '2025-10-12', 40);
                        INSERT INTO markets (business_id, name, start_date, end_date, table_fee_cents,
                                             extra_expenses_cents, currency)
                        VALUES (:b, 'Fair', DATE '2025-10-20', DATE '2025-10-20', 80, 160, 'CAD');
                        """)
                .param("b", business).update();

        mockMvc.perform(get("/api/expenses/month-breakdown").param("from", "2025-10-01").param("to", "2025-10-31")
                        .cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.restockCents").value(50))
                .andExpect(jsonPath("$.runningCents").value(310))
                .andExpect(jsonPath("$.totalCents").value(360))
                .andExpect(jsonPath("$.previousTotalCents").value(7))
                // The market's table fee and extra expenses are separate costs; the extra is the largest.
                .andExpect(jsonPath("$.largestExpense.description").value("Fair extra expenses"))
                .andExpect(jsonPath("$.largestExpense.totalCents").value(160))
                .andExpect(jsonPath("$.largestExpense.incurredAt").value("2025-10-20T00:00:00Z"))
                .andExpect(jsonPath("$.topRestockItems[*].name", contains("Clay")));
    }

    @Test
    void tagCountsOnlyCostsWithThatFirstTag() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        int clay = insertItem(business, "Clay");
        tag(insertExpense(business, OffsetDateTime.parse("2025-10-03T12:00:00Z"), clay, 2, 50), "craft fair", "studio");
        int rent = tag(insertExpense(business, OffsetDateTime.parse("2025-10-04T12:00:00Z"), null, 1, 250), "studio");
        insertExpense(business, OffsetDateTime.parse("2025-10-06T12:00:00Z"), null, 1, 5);
        tag(insertExpense(business, OffsetDateTime.parse("2025-09-20T12:00:00Z"), null, 1, 30), "craft fair");
        tag(insertExpense(business, OffsetDateTime.parse("2025-09-21T12:00:00Z"), null, 1, 1000), "studio");
        jdbcClient.sql("""
                        INSERT INTO online_expenses (business_id, spent_on, amount_cents, tags)
                        VALUES (:b, DATE '2025-10-05', 10, ARRAY['craft fair']);
                        INSERT INTO markets (business_id, name, start_date, end_date, table_fee_cents, currency, tags)
                        VALUES (:b, 'Fair', DATE '2025-10-20', DATE '2025-10-20', 80, 'CAD', ARRAY['craft fair']);
                        """)
                .param("b", business).update();
        String from = "2025-10-01";
        String to = "2025-10-31";

        // Only costs whose FIRST tag is "craft fair": the clay restock, the online cost and the
        // market's fee this period, and the Sep 20 cost in the period before.
        mockMvc.perform(get("/api/expenses/month-breakdown").param("from", from).param("to", to)
                        .param("tag", "craft fair").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.restockCents").value(50))
                .andExpect(jsonPath("$.runningCents").value(90))
                .andExpect(jsonPath("$.totalCents").value(140))
                .andExpect(jsonPath("$.previousTotalCents").value(30))
                .andExpect(jsonPath("$.largestExpense.description").value("Fair table fee"))
                .andExpect(jsonPath("$.topRestockItems[*].name", contains("Clay")));
        mockMvc.perform(get("/api/expenses/month-breakdown").param("from", from).param("to", to)
                        .param("tag", "studio", "Untagged").cookie(cookie))
                .andExpect(jsonPath("$.restockCents").value(0))
                .andExpect(jsonPath("$.totalCents").value(255))
                .andExpect(jsonPath("$.previousTotalCents").value(1000))
                .andExpect(jsonPath("$.largestExpense.id").value(rent))
                .andExpect(jsonPath("$.topRestockItems").isEmpty());
        // Every cost without a tag filter, as before.
        mockMvc.perform(get("/api/expenses/month-breakdown").param("from", from).param("to", to).cookie(cookie))
                .andExpect(jsonPath("$.totalCents").value(395));
    }

    /** Sets an expense's tags, first one first; returns its id. */
    private int tag(int expenseId, String... tags) {
        // A Postgres array literal, since a Java array parameter would be expanded into a list.
        String array = "{" + String.join(",", Arrays.stream(tags).map(tag -> '"' + tag + '"').toList()) + "}";
        jdbcClient.sql("UPDATE expenses SET tags = CAST(:tags AS TEXT[]) WHERE id = :id")
                .param("tags", array).param("id", expenseId)
                .update();
        return expenseId;
    }

    @Test
    void aOneDayPeriodComparesWithTheDayBefore() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        OffsetDateTime oct5 = OffsetDateTime.parse("2025-10-05T00:00:00Z");
        insertExpense(business, oct5.minusHours(1), null, 1, 400);       // Oct 4
        insertExpense(business, oct5.plusHours(12), null, 1, 600);       // Oct 5

        mockMvc.perform(get("/api/expenses/month-breakdown").param("from", "2025-10-05").param("to", "2025-10-05")
                        .cookie(cookie))
                .andExpect(jsonPath("$.previousPeriodStart").value(oct5.minusDays(1).toInstant().toString()))
                .andExpect(jsonPath("$.totalCents").value(600))
                .andExpect(jsonPath("$.previousTotalCents").value(400));
    }

    @Test
    void aPeriodNeedsBothEndsTheRightWayRound() throws Exception {
        Cookie cookie = registerAndLogin();

        mockMvc.perform(get("/api/expenses/month-breakdown").param("to", "2025-09-01").cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("Give both 'from' and 'to', or neither"));
        mockMvc.perform(get("/api/expenses/month-breakdown").param("from", "2025-11-30").param("to", "2025-09-01")
                        .cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("'from' must be on or before 'to'"));
    }

    @Test
    void splitsThisMonthsSpendingAndRanksRestockedItems() throws Exception {
        Cookie mine = registerAndLogin();
        Cookie theirs = registerAndLogin();
        int business = businessId(mine);
        int print = insertItem(business, "Flower Print");
        int keychain = insertItem(business, "Keychain");
        int sticker = insertItem(business, "Sticker");
        insertExpense(business, MONTH_START, print, 100, 7500);
        insertExpense(business, MONTH_START.plusMinutes(2), print, 100, 7500);
        insertExpense(business, MONTH_START.plusMinutes(1), keychain, 10, 2000);
        insertExpense(business, MONTH_START.plusMinutes(1), sticker, 50, 2000);     // ties keychain: by name
        insertExpense(business, MONTH_START.plusMinutes(3), null, 1, 2500);         // running cost
        insertExpense(business, MONTH_START.minusSeconds(1), print, 1, 9999);    // last month
        insertExpense(business, MONTH_START.plusMonths(1), null, 1, 9999);       // next month
        int theirItem = insertItem(businessId(theirs), "Theirs");
        insertExpense(businessId(theirs), MONTH_START.plusHours(1), theirItem, 1, 9999);

        mockMvc.perform(get("/api/expenses/month-breakdown").cookie(mine))
                .andExpect(jsonPath("$.restockCents").value(19000))
                .andExpect(jsonPath("$.runningCents").value(2500))
                .andExpect(jsonPath("$.totalCents").value(21500))
                .andExpect(jsonPath("$.topRestockItems[*].name", contains("Flower Print", "Keychain", "Sticker")))
                .andExpect(jsonPath("$.topRestockItems[0].id").value(print))
                .andExpect(jsonPath("$.topRestockItems[0].units").value(200))
                .andExpect(jsonPath("$.topRestockItems[0].spentCents").value(15000));
    }

    @Test
    void listsAtMostFiveRestockedItems() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        for (int i = 1; i <= 6; i++) {
            insertExpense(business, MONTH_START.plusMinutes(i), insertItem(business, "Item " + i), 1, i * 100);
        }

        mockMvc.perform(get("/api/expenses/month-breakdown").cookie(cookie))
                .andExpect(jsonPath("$.topRestockItems[*].name",
                        contains("Item 6", "Item 5", "Item 4", "Item 3", "Item 2")));
    }

    @Test
    void aRestockWhoseItemWasDeletedCountsAsRunning() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        int print = insertItem(business, "Flower Print");
        insertExpense(business, MONTH_START, print, 10, 1000);
        jdbcClient.sql("DELETE FROM items WHERE id = :id").param("id", print).update();

        mockMvc.perform(get("/api/expenses/month-breakdown").cookie(cookie))
                .andExpect(jsonPath("$.restockCents").value(0))
                .andExpect(jsonPath("$.runningCents").value(1000))
                .andExpect(jsonPath("$.topRestockItems").isEmpty());
    }
}
