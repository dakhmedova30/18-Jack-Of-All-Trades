package ca.jackofalltrades.seed;

import ca.jackofalltrades.auth.Business;
import ca.jackofalltrades.auth.BusinessRepository;
import ca.jackofalltrades.channels.ChannelService;
import ca.jackofalltrades.commissions.CommissionExpenseInput;
import ca.jackofalltrades.commissions.CommissionInput;
import ca.jackofalltrades.commissions.CommissionService;
import ca.jackofalltrades.common.security.CurrentBusiness;
import ca.jackofalltrades.discounts.DiscountInput;
import ca.jackofalltrades.discounts.DiscountResponse;
import ca.jackofalltrades.discounts.DiscountService;
import ca.jackofalltrades.items.Item;
import ca.jackofalltrades.items.ItemRepository;
import ca.jackofalltrades.markets.MarketInput;
import ca.jackofalltrades.markets.MarketService;
import ca.jackofalltrades.miscellaneous.MiscExpenseInput;
import ca.jackofalltrades.miscellaneous.MiscellaneousInput;
import ca.jackofalltrades.miscellaneous.MiscellaneousService;
import ca.jackofalltrades.onlineshop.OnlineExpenseInput;
import ca.jackofalltrades.onlineshop.OnlineShopService;
import ca.jackofalltrades.sales.SaleInput;
import ca.jackofalltrades.sales.SaleService;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Component;

/**
 * Sample discounts, markets, commissions, a miscellaneous group and online shop expenses for the
 * demo account. Each of those sections is filled only while it is empty, so an account that
 * already has data (like the live demo's) gets the sections it is missing and keeps everything
 * else; only its products' stock goes down, by what the sample sales sell. A section that is
 * emptied again is filled again on the next startup. Sales link to the sample products by name;
 * a line whose product is missing, inactive or short on stock is left out, so data the owner has
 * changed doesn't make a sale fail. Runs as the business (see {@link DemoSampleData}), through
 * the normal services.
 */
@Component
class DemoSectionData {

    /** A sale line: {@code quantity} of the item named {@code product}. */
    private record Line(String product, int quantity) {}

    /** A sale dated {@code daysAgo} days before today at {@code hour}:00 UTC. */
    private record Sale(int daysAgo, int hour, List<Line> lines, Integer tipCents, String discount) {}

    private static final String PRINTS_DEAL = "Buy 2 prints, get 1 free";

    private static final List<Sale> MARKET_SALES = List.of(
            new Sale(20, 11, List.of(new Line("Floral Art Print (8x10)", 3)), null, PRINTS_DEAL),
            new Sale(20, 13, List.of(new Line("Botanical Greeting Card", 2),
                    new Line("Pressed Flower Bookmark", 1)), 500, null),
            new Sale(20, 15, List.of(new Line("Pressed Flower Bookmark", 2)), null, null));

    private static final Sale COMMISSION_SALE =
            new Sale(11, 14, List.of(new Line("Custom Pet Portrait", 1)), null, null);

    private static final Sale MISC_SALE =
            new Sale(9, 12, List.of(new Line("Gift Wrapping Sheet", 2)), null, null);

    private final CurrentBusiness currentBusiness;
    private final BusinessRepository businesses;
    private final ItemRepository items;
    private final ChannelService channelService;
    private final SaleService saleService;
    private final DiscountService discountService;
    private final MarketService marketService;
    private final CommissionService commissionService;
    private final MiscellaneousService miscellaneousService;
    private final OnlineShopService onlineShopService;

    DemoSectionData(CurrentBusiness currentBusiness, BusinessRepository businesses, ItemRepository items,
            ChannelService channelService, SaleService saleService, DiscountService discountService,
            MarketService marketService, CommissionService commissionService,
            MiscellaneousService miscellaneousService, OnlineShopService onlineShopService) {
        this.currentBusiness = currentBusiness;
        this.businesses = businesses;
        this.items = items;
        this.channelService = channelService;
        this.saleService = saleService;
        this.discountService = discountService;
        this.marketService = marketService;
        this.commissionService = commissionService;
        this.miscellaneousService = miscellaneousService;
        this.onlineShopService = onlineShopService;
    }

    /** Fills each empty section; returns whether any was filled. Discounts go first, as market sales use one. */
    boolean addToEmptySections(Instant now) {
        LocalDate today = LocalDate.ofInstant(now, ZoneOffset.UTC);
        String currency = businesses.findById(currentBusiness.id()).map(Business::getCurrency).orElseThrow();
        boolean added = false;
        if (discountService.list().isEmpty()) {
            addDiscounts(currency);
            added = true;
        }
        if (marketService.list().isEmpty()) {
            addMarkets(today, now, currency);
            added = true;
        }
        if (commissionService.list().isEmpty()) {
            addCommissions(today, now, currency);
            added = true;
        }
        if (miscellaneousService.list().isEmpty()) {
            addMiscellaneous(today, now, currency);
            added = true;
        }
        if (onlineShopService.listExpenses(null).isEmpty()) {
            addOnlineExpenses(today, currency);
            added = true;
        }
        return added;
    }

    private void addDiscounts(String currency) {
        discountService.create(new DiscountInput(PRINTS_DEAL, "prints", "PRESET", false, "PERCENT",
                BigDecimal.valueOf(100), 2, 1, null, currency));
        discountService.create(new DiscountInput("Card bundle", "cards", "PER_AMOUNT", false, null, null, null,
                null, List.of(new DiscountInput.Tier(3, 1200), new DiscountInput.Tier(5, 2000)), currency));
        discountService.create(new DiscountInput("Loyal customer", null, "SOLID", false, "AMOUNT",
                new BigDecimal("5.00"), null, null, null, currency));
        discountService.create(new DiscountInput("Card payment fee", null, "SOLID", true, "PERCENT",
                BigDecimal.valueOf(3), null, null, null, currency));
    }

    private void addMarkets(LocalDate today, Instant now, String currency) {
        int craftFair = marketService.create(new MarketInput("Community Craft Fair", today.minusDays(20),
                today.minusDays(20), "Community Centre, Toronto", 6000, 1500, currency, null, "ACCEPTED", "YES",
                List.of("craft fair"))).id();
        marketService.create(new MarketInput("Holiday Night Market", today.plusDays(14), today.plusDays(15),
                "Distillery District, Toronto", 8500, 0, currency, null, "ACCEPTED", "YES",
                List.of("night market")));
        marketService.create(new MarketInput("Makers Pop-Up", today.plusDays(35), today.plusDays(35),
                "Library Hall, Toronto", 4000, 0, currency, null, "PENDING", "PENDING", List.of("pop-up")));
        for (Sale sale : MARKET_SALES) {
            record(sale, now, "In person", List.of(), craftFair, null, null);
        }
    }

    private void addCommissions(LocalDate today, Instant now, String currency) {
        int portrait = commissionService.create(new CommissionInput("Pet portrait for Sam", "sam@example.com",
                "Watercolour portrait of a golden retriever, 8x10", today.minusDays(30), today.minusDays(10),
                List.of("portrait"))).id();
        commissionService.createExpense(portrait, new CommissionExpenseInput(today.minusDays(28),
                "Watercolour paper", "supplies", 1800, currency, List.of()));
        record(COMMISSION_SALE, now, "Commission", List.of(), null, portrait, null);

        int placeCards = commissionService.create(new CommissionInput("Wedding place cards", "",
                "Botanical place cards for 40 guests", today.minusDays(5), today.plusDays(30),
                List.of("wedding"))).id();
        commissionService.createExpense(placeCards, new CommissionExpenseInput(today.minusDays(4),
                "Card stock", "supplies", 2500, currency, List.of()));
    }

    private void addMiscellaneous(LocalDate today, Instant now, String currency) {
        int clearOut = miscellaneousService.create(new MiscellaneousInput("Studio clear-out sale",
                today.minusDays(9), List.of("clear-out"))).id();
        miscellaneousService.createExpense(clearOut, new MiscExpenseInput(today.minusDays(9), "Table rental",
                "fees", 1000, currency, List.of()));
        List<SaleInput.Line> oneTimeItems = List.of(
                new SaleInput.Line(null, 3, "Old picture frame", 500, false, false),
                new SaleInput.Line(null, 1, "Yarn bundle", 800, false, false));
        record(MISC_SALE, now, "Misc", oneTimeItems, null, null, clearOut);
    }

    private void addOnlineExpenses(LocalDate today, String currency) {
        onlineShopService.createExpense(new OnlineExpenseInput(today.minusDays(35), "Shop listing fees", "fees",
                640, currency, List.of()));
        onlineShopService.createExpense(new OnlineExpenseInput(today.minusDays(20), "Shipping supplies",
                "shipping", 2250, currency, List.of()));
        onlineShopService.createExpense(new OnlineExpenseInput(today, "Payment processing fees", "fees", 980,
                currency, List.of()));
    }

    /**
     * Records {@code sale} plus any {@code extraLines}, skipping product lines that can't be sold
     * right now; nothing is recorded if no line is left.
     */
    private void record(Sale sale, Instant now, String channel, List<SaleInput.Line> extraLines,
            Integer marketId, Integer commissionId, Integer miscId) {
        List<SaleInput.Line> lines = new ArrayList<>(sellableLines(sale.lines()));
        lines.addAll(extraLines);
        if (lines.isEmpty()) {
            return;
        }
        List<Integer> discountIds = sale.discount() == null ? List.of()
                : discountService.list().stream()
                        .filter(discount -> discount.name().equals(sale.discount()))
                        .map(DiscountResponse::id)
                        .limit(1)
                        .toList();
        saleService.record(new SaleInput(DemoSampleData.daysAgo(now, sale.daysAgo(), sale.hour()),
                DemoSampleData.channelId(channelService.list(), channel), "", List.of(), lines, marketId, null,
                sale.tipCents(), discountIds, commissionId, miscId, null));
    }

    /** The lines whose product exists by that name, is active and has the stock. */
    private List<SaleInput.Line> sellableLines(List<Line> lines) {
        Map<String, Item> byName = new HashMap<>();
        for (Item item : items.findAllByBusinessIdOrderByIdAsc(currentBusiness.id())) {
            byName.putIfAbsent(item.getName(), item);
        }
        List<SaleInput.Line> sellable = new ArrayList<>();
        for (Line line : lines) {
            Optional.ofNullable(byName.get(line.product()))
                    .filter(item -> item.isActive() && item.getQuantity() >= line.quantity())
                    .ifPresent(item -> sellable.add(new SaleInput.Line(item.getId(), line.quantity())));
        }
        return sellable;
    }
}
