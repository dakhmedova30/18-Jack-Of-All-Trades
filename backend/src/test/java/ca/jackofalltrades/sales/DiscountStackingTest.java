package ca.jackofalltrades.sales;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ca.jackofalltrades.PostgresTestBase;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.util.Arrays;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Several discounts and charges on one sale (contract §4 and §4.6): each works on the paid items
 * it applies to, in the order given, together they never take off more than those items cost,
 * and free lines get none of them. Amounts are CAD, the account's currency.
 */
class DiscountStackingTest extends PostgresTestBase {

    @Autowired
    private JdbcClient jdbc;

    private Cookie cookie;
    private int channel;
    /** $10.00, tagged "prints". */
    private int print;
    /** $5.00, tagged "cards". */
    private int card;
    private int buyTwoPrintsGetOneFree;
    private int fiveDollarsOff;
    private int hundredDollarsOff;
    private int threePercentFee;

    private int createDiscount(String json) throws Exception {
        String body = mockMvc.perform(post("/api/discounts").cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    private int item(int business, String name, int priceCents, String tag) {
        return jdbc.sql("""
                        INSERT INTO items (business_id, name, quantity, unit_price_cents, tags)
                        VALUES (:b, :name, 20, :price, ARRAY[:tag]) RETURNING id
                        """)
                .param("b", business).param("name", name).param("price", priceCents).param("tag", tag)
                .query(Integer.class).single();
    }

    private ResultActions recordSale(String lines, int... discountIds) throws Exception {
        String ids = Arrays.stream(discountIds).mapToObj(String::valueOf).collect(Collectors.joining(", "));
        return mockMvc.perform(post("/api/sales").cookie(cookie).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"soldAt": "2026-10-15T12:00:00Z", "channelId": %d, "items": [%s], "discountIds": [%s]}
                        """.formatted(channel, lines, ids)));
    }

    private String line(int itemId, int quantity) {
        return "{\"itemId\": %d, \"quantity\": %d}".formatted(itemId, quantity);
    }

    @BeforeEach
    void aShopWithFourDiscounts() throws Exception {
        cookie = registerAndLogin();
        int business = businessId(cookie);
        channel = jdbc.sql("SELECT id FROM channels WHERE business_id = :b AND name = 'In person'")
                .param("b", business).query(Integer.class).single();
        print = item(business, "Print", 1000, "prints");
        card = item(business, "Card", 500, "cards");
        buyTwoPrintsGetOneFree = createDiscount("""
                {"name": "Buy 2 prints, get 1 free", "appliesTo": "prints", "kind": "PRESET",
                 "valueType": "PERCENT", "value": 100, "buyCount": 2, "getCount": 1}
                """);
        fiveDollarsOff = createDiscount("""
                {"name": "$5 off", "kind": "SOLID", "valueType": "AMOUNT", "value": 5}
                """);
        hundredDollarsOff = createDiscount("""
                {"name": "$100 off", "kind": "SOLID", "valueType": "AMOUNT", "value": 100}
                """);
        threePercentFee = createDiscount("""
                {"name": "3% fee", "kind": "SOLID", "isCharge": true, "valueType": "PERCENT", "value": 3}
                """);
    }

    @Test
    void discountsAndAChargeAddUpOnTheSameSale() throws Exception {
        // 3 prints ($30) and 2 cards ($10), plus a free card: $40 of paid items.
        String freeCard = "{\"itemId\": %d, \"quantity\": 1, \"isFree\": true}".formatted(card);
        recordSale(line(print, 3) + ", " + line(card, 2) + ", " + freeCard,
                        buyTwoPrintsGetOneFree, fiveDollarsOff, threePercentFee)
                .andExpect(status().isCreated())
                // One print free (prints only), $5 off everything, then 3% of the $40 added.
                .andExpect(jsonPath("$.items[?(@.kind == 'DISCOUNT')].itemName",
                        contains("Buy 2 prints, get 1 free", "$5 off")))
                .andExpect(jsonPath("$.items[?(@.kind == 'DISCOUNT')].totalCents", contains(-1000, -500)))
                .andExpect(jsonPath("$.items[?(@.kind == 'CHARGE')].totalCents", contains(120)))
                .andExpect(jsonPath("$.totalCents").value(4000 - 1000 - 500 + 120));
        // The free card still left stock.
        assertThat(jdbc.sql("SELECT quantity FROM items WHERE id = :id").param("id", card)
                .query(Integer.class).single()).isEqualTo(17);
    }

    @Test
    void discountsNeverTakeOffMoreThanThePaidItemsCost() throws Exception {
        // The $100 discount takes the whole $5 card, so the $5 discount after it has nothing left.
        recordSale(line(card, 1), hundredDollarsOff, fiveDollarsOff)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.items[?(@.kind == 'DISCOUNT')].itemName", contains("$100 off")))
                .andExpect(jsonPath("$.items[?(@.kind == 'DISCOUNT')].totalCents", contains(-500)))
                .andExpect(jsonPath("$.totalCents").value(0));
    }

    @Test
    void aDiscountForOneTagLeavesOtherItemsAlone() throws Exception {
        recordSale(line(card, 3), buyTwoPrintsGetOneFree)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.items[?(@.kind == 'DISCOUNT')]").isEmpty())
                .andExpect(jsonPath("$.totalCents").value(1500));
    }

    @Test
    void aChargeIsWorkedOutOnThePaidItemsBeforeDiscounts() throws Exception {
        // 3% of $10, whether the charge comes before or after the $5 discount.
        recordSale(line(print, 1), threePercentFee, fiveDollarsOff)
                .andExpect(jsonPath("$.items[?(@.kind == 'CHARGE')].totalCents", contains(30)))
                .andExpect(jsonPath("$.totalCents").value(1000 + 30 - 500));
        recordSale(line(print, 1), fiveDollarsOff, threePercentFee)
                .andExpect(jsonPath("$.items[?(@.kind == 'CHARGE')].totalCents", contains(30)))
                .andExpect(jsonPath("$.totalCents").value(1000 - 500 + 30));
    }
}
