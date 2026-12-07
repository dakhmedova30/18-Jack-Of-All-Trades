package ca.jackofalltrades.sales;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ca.jackofalltrades.PostgresTestBase;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * One business can never see, change or use another's markets, Online Shop expenses,
 * commissions, miscellaneous groups or discounts: another business's id behaves like one that
 * doesn't exist (contract §1).
 */
class SalesPagesIsolationTest extends PostgresTestBase {

    private static final String MARKET = """
            {"name": "Fair", "startDate": "2026-10-15", "endDate": "2026-10-15", "tableFeeCents": 100,
             "extraExpensesCents": 0, "currency": "CAD", "status": "ACCEPTED", "going": "YES"}
            """;
    private static final String COMMISSION = """
            {"name": "Portrait", "receivedOn": "2026-10-01", "deadline": "2026-12-01"}
            """;
    private static final String MISC = """
            {"name": "Clear-out", "receivedOn": "2026-10-01"}
            """;
    private static final String EXPENSE = """
            {"spentOn": "2026-10-15", "description": "Paper", "amountCents": 300, "currency": "CAD"}
            """;
    private static final String DISCOUNT = """
            {"name": "Loyal customer", "kind": "SOLID", "valueType": "AMOUNT", "value": 5}
            """;

    @Autowired
    private JdbcClient jdbc;

    private Cookie owner;
    private Cookie other;
    private int ownerBusiness;
    private int market;
    private int commission;
    private int commissionExpense;
    private int misc;
    private int miscExpense;
    private int onlineExpense;
    private int discount;

    private ResultActions send(Cookie cookie, MockHttpServletRequestBuilder request, String json) throws Exception {
        return mockMvc.perform(request.cookie(cookie).contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private int create(Cookie cookie, String path, String json) throws Exception {
        String body = send(cookie, post(path), json).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    private static String ids(int id) {
        return "{\"ids\": [" + id + "]}";
    }

    private int count(String table) {
        return jdbc.sql("SELECT count(*) FROM " + table + " WHERE business_id = :b")
                .param("b", ownerBusiness).query(Integer.class).single();
    }

    /** The owner's records: one of each kind, the expenses dated Oct 15, 2026. */
    @BeforeEach
    void ownerHasOneOfEverything() throws Exception {
        owner = registerAndLogin();
        other = registerAndLogin();
        ownerBusiness = businessId(owner);
        market = create(owner, "/api/markets", MARKET);
        commission = create(owner, "/api/commissions", COMMISSION);
        commissionExpense = create(owner, "/api/commissions/" + commission + "/expenses", EXPENSE);
        misc = create(owner, "/api/miscellaneous", MISC);
        miscExpense = create(owner, "/api/miscellaneous/" + misc + "/expenses", EXPENSE);
        onlineExpense = create(owner, "/api/online-shop/expenses", EXPENSE);
        discount = create(owner, "/api/discounts", DISCOUNT);
    }

    private void expectOwnerKeepsEverything() {
        assertThat(count("markets")).as("markets").isEqualTo(1);
        assertThat(count("commissions")).as("commissions").isEqualTo(1);
        assertThat(count("commission_expenses")).as("commission expenses").isEqualTo(1);
        assertThat(count("miscellaneous_records")).as("miscellaneous groups").isEqualTo(1);
        assertThat(count("misc_expenses")).as("miscellaneous expenses").isEqualTo(1);
        assertThat(count("online_expenses")).as("online expenses").isEqualTo(1);
        assertThat(count("discounts")).as("discounts").isEqualTo(1);
    }

    @Test
    void listsShowOnlyTheBusinesssOwnRecords() throws Exception {
        for (String path : new String[] {"/api/markets", "/api/commissions", "/api/miscellaneous",
                "/api/discounts", "/api/online-shop/expenses", "/api/online-shop/expenses?month=2026-10",
                "/api/commissions/expenses/unassigned", "/api/miscellaneous/expenses/unassigned"}) {
            mockMvc.perform(get(path).cookie(other))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$").isEmpty());
        }
        mockMvc.perform(get("/api/markets").cookie(owner)).andExpect(jsonPath("$[0].id").value(market));
    }

    @Test
    void anotherBusinesssRecordIsNotFound() throws Exception {
        for (String path : new String[] {"/api/markets/" + market, "/api/commissions/" + commission,
                "/api/miscellaneous/" + misc, "/api/discounts/" + discount,
                "/api/commissions/" + commission + "/expenses", "/api/miscellaneous/" + misc + "/expenses"}) {
            mockMvc.perform(get(path).cookie(other)).andExpect(status().isNotFound());
        }
    }

    @Test
    void anotherBusinessCantChangeOrDeleteTheRecords() throws Exception {
        send(other, patch("/api/markets/" + market), MARKET).andExpect(status().isNotFound());
        send(other, patch("/api/commissions/" + commission), COMMISSION).andExpect(status().isNotFound());
        send(other, patch("/api/miscellaneous/" + misc), MISC).andExpect(status().isNotFound());
        send(other, patch("/api/discounts/" + discount), DISCOUNT).andExpect(status().isNotFound());
        send(other, patch("/api/online-shop/expenses/" + onlineExpense), EXPENSE).andExpect(status().isNotFound());
        send(other, patch("/api/commissions/" + commission + "/expenses/" + commissionExpense), EXPENSE)
                .andExpect(status().isNotFound());
        send(other, patch("/api/miscellaneous/" + misc + "/expenses/" + miscExpense), EXPENSE)
                .andExpect(status().isNotFound());
        // Nor add expenses to them.
        send(other, post("/api/commissions/" + commission + "/expenses"), EXPENSE).andExpect(status().isNotFound());
        send(other, post("/api/miscellaneous/" + misc + "/expenses"), EXPENSE).andExpect(status().isNotFound());

        for (String path : new String[] {"/api/markets/" + market, "/api/commissions/" + commission,
                "/api/miscellaneous/" + misc, "/api/discounts/" + discount,
                "/api/online-shop/expenses/" + onlineExpense,
                "/api/commissions/" + commission + "/expenses/" + commissionExpense,
                "/api/miscellaneous/" + misc + "/expenses/" + miscExpense}) {
            mockMvc.perform(delete(path).cookie(other)).andExpect(status().isNotFound());
        }

        expectOwnerKeepsEverything();
        mockMvc.perform(get("/api/markets/" + market).cookie(owner))
                .andExpect(jsonPath("$.name").value("Fair"));
    }

    @Test
    void bulkDeletesSkipAnotherBusinesssIds() throws Exception {
        for (String[] request : new String[][] {
                {"/api/markets/bulk-delete", ids(market)},
                {"/api/commissions/bulk-delete", ids(commission)},
                {"/api/miscellaneous/bulk-delete", ids(misc)},
                {"/api/discounts/bulk-delete", ids(discount)},
                {"/api/online-shop/expenses/bulk-delete", ids(onlineExpense)},
                {"/api/online-shop/months/bulk-delete", "{\"months\": [\"2026-10\"]}"}}) {
            send(other, post(request[0]), request[1])
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.deleted").value(0));
        }
        expectOwnerKeepsEverything();
    }

    @Test
    void unassignedExpensesStayWithTheirBusiness() throws Exception {
        // Deleting the commission and the group moves their expenses to the owner's unassigned lists.
        mockMvc.perform(delete("/api/commissions/" + commission).cookie(owner)).andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/miscellaneous/" + misc).cookie(owner)).andExpect(status().isNoContent());

        mockMvc.perform(get("/api/commissions/expenses/unassigned").cookie(other))
                .andExpect(jsonPath("$").isEmpty());
        mockMvc.perform(get("/api/miscellaneous/expenses/unassigned").cookie(other))
                .andExpect(jsonPath("$").isEmpty());
        mockMvc.perform(delete("/api/commissions/expenses/unassigned/" + commissionExpense).cookie(other))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/miscellaneous/expenses/unassigned/" + miscExpense).cookie(other))
                .andExpect(status().isNotFound());
        send(other, post("/api/commissions/expenses/unassigned/bulk-delete"), ids(commissionExpense))
                .andExpect(jsonPath("$.deleted").value(0));
        send(other, post("/api/miscellaneous/expenses/unassigned/bulk-delete"), ids(miscExpense))
                .andExpect(jsonPath("$.deleted").value(0));

        mockMvc.perform(get("/api/commissions/expenses/unassigned").cookie(owner))
                .andExpect(jsonPath("$[0].id").value(commissionExpense));
        mockMvc.perform(get("/api/miscellaneous/expenses/unassigned").cookie(owner))
                .andExpect(jsonPath("$[0].id").value(miscExpense));
    }

    @Test
    void aSaleCantUseAnotherBusinesssRecords() throws Exception {
        int otherBusiness = businessId(other);
        int channel = jdbc.sql("SELECT id FROM channels WHERE business_id = :b AND name = 'In person'")
                .param("b", otherBusiness).query(Integer.class).single();
        int item = jdbc.sql("""
                        INSERT INTO items (business_id, name, quantity, unit_price_cents)
                        VALUES (:b, 'Print', 10, 1000) RETURNING id
                        """).param("b", otherBusiness).query(Integer.class).single();
        String sale = """
                {"soldAt": "2026-10-15T12:00:00Z", "channelId": %d, "items": [{"itemId": %d, "quantity": 1}], %s}
                """;

        send(other, post("/api/sales"), sale.formatted(channel, item, "\"marketId\": " + market))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("Market " + market + " does not exist"));
        send(other, post("/api/sales"), sale.formatted(channel, item, "\"commissionId\": " + commission))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("Commission " + commission + " does not exist"));
        send(other, post("/api/sales"), sale.formatted(channel, item, "\"miscId\": " + misc))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("Miscellaneous group " + misc + " does not exist"));
        send(other, post("/api/sales"), sale.formatted(channel, item, "\"discountIds\": [" + discount + "]"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.message").value("Discount " + discount + " does not exist"));

        // Nothing was saved, so no stock was taken.
        assertThat(jdbc.sql("SELECT quantity FROM items WHERE id = :id").param("id", item)
                .query(Integer.class).single()).isEqualTo(10);
        mockMvc.perform(get("/api/sales?marketId=" + market).cookie(other)).andExpect(jsonPath("$.total").value(0));
    }
}
