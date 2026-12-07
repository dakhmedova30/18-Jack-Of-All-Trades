package ca.jackofalltrades.sales;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ca.jackofalltrades.PostgresTestBase;
import jakarta.servlet.http.Cookie;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Contract §4: GET /api/sales/month-summary for the current UTC month. Uses the real clock, so
 * a run that crosses midnight at the end of a month could see the wrong month.
 */
class SaleMonthSummaryTest extends PostgresTestBase {

    private static final OffsetDateTime MONTH_START =
            LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1).atStartOfDay().atOffset(ZoneOffset.UTC);

    @Autowired
    private JdbcClient jdbcClient;

    /** Inserts a sale with one line totalling {@code totalCents}, and returns its id. */
    private int insertSale(int businessId, OffsetDateTime soldAt, int totalCents) {
        int saleId = jdbcClient.sql("""
                        INSERT INTO sales (business_id, sold_at, channel_id)
                        VALUES (:b, :soldAt, (SELECT MIN(id) FROM channels WHERE business_id = :b)) RETURNING id
                        """)
                .param("b", businessId).param("soldAt", soldAt)
                .query(Integer.class).single();
        jdbcClient.sql("""
                        INSERT INTO sale_items (sale_id, item_name, quantity, unit_price_cents, total_cents)
                        VALUES (:sale, 'Thing', 1, :total, :total)
                        """)
                .param("sale", saleId).param("total", totalCents)
                .update();
        return saleId;
    }

    private int channelId(int businessId, String name) {
        return jdbcClient.sql("SELECT id FROM channels WHERE business_id = :b AND name = :name")
                .param("b", businessId).param("name", name)
                .query(Integer.class).single();
    }

    /** As {@link #insertSale}, in the business's channel called {@code channel}. */
    private int insertSale(int businessId, OffsetDateTime soldAt, int totalCents, String channel) {
        int saleId = insertSale(businessId, soldAt, totalCents);
        jdbcClient.sql("UPDATE sales SET channel_id = :c WHERE id = :id")
                .param("c", channelId(businessId, channel)).param("id", saleId)
                .update();
        return saleId;
    }

    @Test
    void requiresLogin() throws Exception {
        mockMvc.perform(get("/api/sales/month-summary")).andExpect(status().isUnauthorized());
    }

    @Test
    void noSalesGivesZerosAndNull() throws Exception {
        Cookie cookie = registerAndLogin();

        mockMvc.perform(get("/api/sales/month-summary").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.periodStart").value(MONTH_START.toInstant().toString()))
                .andExpect(jsonPath("$.periodEnd").value(LocalDate.now(ZoneOffset.UTC).plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().toString()))
                .andExpect(jsonPath("$.saleCount").value(0))
                .andExpect(jsonPath("$.revenueCents").value(0))
                .andExpect(jsonPath("$.averageSaleCents").value(0))
                .andExpect(jsonPath("$.largestSale").isEmpty());
    }

    @Test
    void countsOnlyThisMonthsSalesOfThisBusiness() throws Exception {
        Cookie mine = registerAndLogin();
        Cookie theirs = registerAndLogin();
        int business = businessId(mine);
        insertSale(business, MONTH_START, 100);
        int largest = insertSale(business, MONTH_START.plusMinutes(1), 201);
        insertSale(business, MONTH_START.minusSeconds(1), 5000);         // last month
        insertSale(business, MONTH_START.plusMonths(1), 5000);           // next month
        insertSale(businessId(theirs), MONTH_START.plusHours(1), 5000);  // another business

        mockMvc.perform(get("/api/sales/month-summary").cookie(mine))
                .andExpect(jsonPath("$.saleCount").value(2))
                .andExpect(jsonPath("$.revenueCents").value(301))
                .andExpect(jsonPath("$.averageSaleCents").value(151))   // 150.5 rounds up
                .andExpect(jsonPath("$.largestSale.id").value(largest))
                .andExpect(jsonPath("$.largestSale.soldAt").value(MONTH_START.plusMinutes(1).toInstant().toString()))
                .andExpect(jsonPath("$.largestSale.totalCents").value(201));
    }

    @Test
    void fromAndToCoverThatPeriodWithBothDaysIncluded() throws Exception {
        Cookie mine = registerAndLogin();
        int business = businessId(mine);
        OffsetDateTime sep1 = OffsetDateTime.parse("2025-09-01T00:00:00Z");
        OffsetDateTime dec1 = OffsetDateTime.parse("2025-12-01T00:00:00Z");
        insertSale(business, sep1, 300);                               // Sep 1's first moment
        int largest = insertSale(business, dec1.minusSeconds(1), 900); // Nov 30's last
        insertSale(business, sep1.minusSeconds(1), 5000);              // Aug 31
        insertSale(business, dec1, 5000);                              // Dec 1

        mockMvc.perform(get("/api/sales/month-summary").param("from", "2025-09-01").param("to", "2025-11-30")
                        .cookie(mine))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.periodStart").value(sep1.toInstant().toString()))
                .andExpect(jsonPath("$.periodEnd").value(dec1.toInstant().toString()))
                .andExpect(jsonPath("$.saleCount").value(2))
                .andExpect(jsonPath("$.revenueCents").value(1200))
                .andExpect(jsonPath("$.averageSaleCents").value(600))
                .andExpect(jsonPath("$.largestSale.id").value(largest));
    }

    @Test
    void channelIdCountsOnlyThoseChannelsSales() throws Exception {
        Cookie cookie = registerAndLogin();
        int business = businessId(cookie);
        insertSale(business, MONTH_START, 100, "In person");
        int largestInPerson = insertSale(business, MONTH_START.plusMinutes(1), 300, "In person");
        int online = insertSale(business, MONTH_START.plusMinutes(2), 5000, "Online");
        String inPerson = String.valueOf(channelId(business, "In person"));

        mockMvc.perform(get("/api/sales/month-summary").param("channelId", inPerson).cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.saleCount").value(2))
                .andExpect(jsonPath("$.revenueCents").value(400))
                .andExpect(jsonPath("$.averageSaleCents").value(200))
                .andExpect(jsonPath("$.largestSale.id").value(largestInPerson));
        mockMvc.perform(get("/api/sales/month-summary")
                        .param("channelId", inPerson, String.valueOf(channelId(business, "Online"))).cookie(cookie))
                .andExpect(jsonPath("$.saleCount").value(3))
                .andExpect(jsonPath("$.largestSale.id").value(online));
        mockMvc.perform(get("/api/sales/month-summary").param("channelId", "0").cookie(cookie))
                .andExpect(status().isBadRequest());
    }

    @Test
    void aPeriodNeedsBothEndsTheRightWayRound() throws Exception {
        Cookie cookie = registerAndLogin();

        mockMvc.perform(get("/api/sales/month-summary").param("from", "2025-09-01").cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("Give both 'from' and 'to', or neither"));
        mockMvc.perform(get("/api/sales/month-summary").param("from", "2025-11-30").param("to", "2025-09-01")
                        .cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("'from' must be on or before 'to'"));
        mockMvc.perform(get("/api/sales/month-summary").param("from", "1900-01-01").param("to", "2025-01-01")
                        .cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("The period must be shorter than 100 years"));
        mockMvc.perform(get("/api/sales/month-summary").param("from", "2025-13-01").param("to", "2025-12-31")
                        .cookie(cookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("Invalid value for 'from'"));
    }
}
