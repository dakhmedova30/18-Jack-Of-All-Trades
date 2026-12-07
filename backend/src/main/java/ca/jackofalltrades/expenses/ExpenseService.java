package ca.jackofalltrades.expenses;

import ca.jackofalltrades.common.api.BadRequestException;
import ca.jackofalltrades.common.api.FilterChoices;
import ca.jackofalltrades.common.api.NotFoundException;
import ca.jackofalltrades.common.api.Paginated;
import ca.jackofalltrades.common.api.UtcPeriod;
import ca.jackofalltrades.common.security.CurrentBusiness;
import ca.jackofalltrades.auth.Business;
import ca.jackofalltrades.auth.BusinessRepository;
import ca.jackofalltrades.currency.CurrencyTotals;
import ca.jackofalltrades.items.Item;
import ca.jackofalltrades.items.ItemRepository;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Business rules for expenses (contract §5). The business id always comes from CurrentBusiness.
 *
 * <p>A line that names an item restocks it: recording adds the quantity to stock, and editing
 * or deleting takes it back out first, the mirror image of SaleService. Stock is checked once,
 * after the whole write, so a write is rejected for stock only if it would leave an item with
 * less than zero in stock. Each write is one transaction, and locks the expense row first, then
 * the items it touches in id order (see ExpenseRepository), so an expense can't be undone twice
 * and writes can't deadlock.
 */
@Service
public class ExpenseService {

    /** The demo's describeLines.ts limit, which is also the description field's limit. */
    static final int DESCRIPTION_MAX = 200;

    static final int TOP_RESTOCK_ITEMS = 5;

    private final ExpenseRepository expenses;
    private final ExpenseQueries queries;
    private final ItemRepository items;
    private final CurrentBusiness currentBusiness;
    private final BusinessRepository businesses;
    private final CurrencyTotals currencyTotals;

    public ExpenseService(ExpenseRepository expenses, ExpenseQueries queries, ItemRepository items,
            CurrentBusiness currentBusiness, BusinessRepository businesses, CurrencyTotals currencyTotals) {
        this.expenses = expenses;
        this.queries = queries;
        this.items = items;
        this.currentBusiness = currentBusiness;
        this.businesses = businesses;
        this.currencyTotals = currencyTotals;
    }

    @Transactional(readOnly = true)
    public Paginated<ExpenseResponse> list(String search, String sort, String order, int page, int pageSize,
            String category, String subcategory, String manufacturer, String type, LocalDate from, LocalDate to) {
        String targetCurrency = accountCurrency();
        Paginated<ExpenseResponse> result = queries.findPage(currentBusiness.id(), search, sort, order, page, pageSize,
                category, subcategory, manufacturer, type, from, to);
        return new Paginated<>(result.data().stream()
                .map(expense -> displayedIn(expense, targetCurrency))
                .toList(), result.page(), result.pageSize(), result.total(), result.totalPages());
    }

    @Transactional(readOnly = true)
    public List<ExpenseLineReportResponse> lineReport() {
        String targetCurrency = accountCurrency();
        return queries.findLineReport(currentBusiness.id()).stream()
                .map(line -> line.displayedIn(targetCurrency,
                        currencyTotals.convertCents(line.totalCents(), line.originalCurrency(), targetCurrency)))
                .toList();
    }

    @Transactional(readOnly = true)
    public ExpenseResponse get(int id) {
        return expenses.findByIdAndBusinessId(id, currentBusiness.id())
                .map(ExpenseResponse::from)
                .orElseThrow(() -> new NotFoundException("Expense", id));
    }

    /**
     * Expense Analytics' cards ("Spent", "Where the money goes"...) for {@code from} to {@code to}
     * (both included, UTC days), compared with the same number of days before; or, when neither is
     * given, this UTC calendar month compared with all of last month.
     *
     * @param tags only costs whose first tag ("Untagged" for none) is one of these count, in the
     *     period and the one compared; null, empty or only blanks for every cost
     */
    @Transactional(readOnly = true)
    public ExpenseMonthBreakdown breakdown(LocalDate from, LocalDate to, List<String> tags) {
        UtcPeriod period = UtcPeriod.chosenOrMonth(LocalDate.now(ZoneOffset.UTC), from, to);
        return queries.periodBreakdown(currentBusiness.id(), period.previous().start(), period.start(),
                period.end(), FilterChoices.tags(tags), TOP_RESTOCK_ITEMS, accountCurrency());
    }

    @Transactional
    public ExpenseResponse record(ExpenseInput input) {
        Integer businessId = currentBusiness.id();
        Business business = lockBusiness(businessId);
        Map<Integer, Item> locked = lockItems(businessId, itemIds(input.items()));
        Expense expense = new Expense(businessId);
        apply(expense, input, locked, input.currency() == null ? business.getCurrency() : input.currency());
        return ExpenseResponse.from(expenses.saveAndFlush(expense));
    }

    /**
     * PATCH: takes the old restocks back out of stock, then applies the new input as if recording
     * it. Only the net change has to be in stock, so a restock whose units were partly sold can
     * still be edited as long as the item's stock doesn't go below zero.
     */
    @Transactional
    public ExpenseResponse replace(int id, ExpenseInput input) {
        Integer businessId = currentBusiness.id();
        lockBusiness(businessId);
        Expense expense = expenses.findLockedByIdAndBusinessId(id, businessId)
                .orElseThrow(() -> new NotFoundException("Expense", id));
        Set<Integer> touched = new LinkedHashSet<>(lineItemIds(List.of(expense)));
        touched.addAll(itemIds(input.items()));
        Map<Integer, Item> locked = lockItems(businessId, touched);
        Map<Integer, Integer> stockBefore = stockOf(locked);

        undoRestocks(expense, locked);
        apply(expense, input, locked,
                input.currency() == null ? expense.getOriginalCurrency() : input.currency());
        requireStockLeft(locked, stockBefore);
        return ExpenseResponse.from(expenses.saveAndFlush(expense));
    }

    @Transactional
    public void delete(int id) {
        Integer businessId = currentBusiness.id();
        Expense expense = expenses.findLockedByIdAndBusinessId(id, businessId)
                .orElseThrow(() -> new NotFoundException("Expense", id));
        Map<Integer, Item> locked = lockItems(businessId, lineItemIds(List.of(expense)));
        Map<Integer, Integer> stockBefore = stockOf(locked);
        undoRestocks(expense, locked);
        requireStockLeft(locked, stockBefore);
        expenses.delete(expense);
    }

    /**
     * Deletes those of {@code ids} that are this business's expenses; others are skipped, as in
     * the demo. If any one can't be undone, nothing is deleted.
     */
    @Transactional
    public int bulkDelete(List<Integer> ids) {
        Integer businessId = currentBusiness.id();
        List<Expense> found = expenses.findLockedByIdInAndBusinessIdOrderByIdAsc(new LinkedHashSet<>(ids), businessId);
        Map<Integer, Item> locked = lockItems(businessId, lineItemIds(found));
        Map<Integer, Integer> stockBefore = stockOf(locked);
        for (Expense expense : found) {
            undoRestocks(expense, locked);
            expenses.delete(expense);
        }
        requireStockLeft(locked, stockBefore);
        return found.size();
    }

    /** Locks the business's items among {@code ids}, in id order. Ids that aren't theirs are simply absent. */
    private Map<Integer, Item> lockItems(Integer businessId, Collection<Integer> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return items.findLockedByIdInAndBusinessIdOrderByIdAsc(ids, businessId).stream()
                .collect(Collectors.toMap(Item::getId, Function.identity()));
    }

    /**
     * Records each input line in order. A restock line checks the item exists, adds the quantity
     * to its stock and copies its current name; a plain-cost line uses its description as the
     * name and doesn't touch stock. Any failure rolls back the transaction.
     */
    private void apply(Expense expense, ExpenseInput input, Map<Integer, Item> locked, String currency) {
        List<ExpenseLine> lines = new ArrayList<>();
        for (ExpenseInput.Line line : input.items()) {
            int total = multiplyCents(line.unitCostCents(), line.quantity());
            if (line.itemId() == null) {
                lines.add(new ExpenseLine(null, line.description(), line.quantity(), line.unitCostCents(), total,
                        line.category(), line.subcategory(), line.manufacturer(), typeFor(line)));
                continue;
            }
            Item item = locked.get(line.itemId());
            if (item == null) {
                throw new BadRequestException("Item " + line.itemId() + " does not exist");
            }
            adjustStock(item, line.quantity());
            lines.add(new ExpenseLine(item.getId(), item.getName(), line.quantity(), line.unitCostCents(), total,
                    line.category(), line.subcategory(), line.manufacturer(), typeFor(line)));
        }
        String description = input.description().isEmpty() ? describe(lines) : input.description();
        expense.replace(OffsetDateTime.parse(input.incurredAt()).toInstant(), description, input.tags(), lines,
                currency);
    }

    private static String typeFor(ExpenseInput.Line line) {
        return line.type() == null ? (line.itemId() == null ? "other" : "product") : line.type();
    }

    private Business lockBusiness(Integer businessId) {
        return businesses.findLockedById(businessId)
                .orElseThrow(() -> new NotFoundException("Business", businessId));
    }

    private String accountCurrency() {
        return businesses.findById(currentBusiness.id())
                .map(Business::getCurrency)
                .orElseThrow(() -> new NotFoundException("Business", currentBusiness.id()));
    }

    private ExpenseResponse displayedIn(ExpenseResponse expense, String targetCurrency) {
        long converted = currencyTotals.convertCents(expense.totalCents(), expense.originalCurrency(), targetCurrency);
        return expense.displayedIn(targetCurrency, converted);
    }

    /**
     * Takes each restock back out of stock, as the demo's undoLines. Lines whose item was deleted
     * (itemId null) are skipped. Stock may dip below zero here; {@link #requireStockLeft} checks
     * the result once the whole write is done.
     */
    private static void undoRestocks(Expense expense, Map<Integer, Item> locked) {
        for (ExpenseLine line : expense.getLines()) {
            Item item = line.getItemId() == null ? null : locked.get(line.getItemId());
            if (item != null) {
                adjustStock(item, -line.getQuantity());
            }
        }
    }

    private static Map<Integer, Integer> stockOf(Map<Integer, Item> locked) {
        return locked.values().stream().collect(Collectors.toMap(Item::getId, Item::getQuantity));
    }

    /**
     * Rejects the write if it left any item below zero in stock: it takes back restocked units
     * that have since been sold. Throwing rolls back the whole transaction.
     */
    private static void requireStockLeft(Map<Integer, Item> locked, Map<Integer, Integer> stockBefore) {
        locked.values().stream()
                .filter(item -> item.getQuantity() < 0)
                .min(Comparator.comparing(Item::getId))
                .ifPresent(item -> {
                    int before = stockBefore.get(item.getId());
                    throw new BadRequestException("Can't undo the restock of \"" + item.getName() + "\": only "
                            + before + " in stock, need to remove " + (before - item.getQuantity())
                            + " (some may have already been sold)");
                });
    }

    private static void adjustStock(Item item, int delta) {
        try {
            item.adjustQuantity(delta);
        } catch (ArithmeticException e) {
            throw new BadRequestException("Number is out of range");
        }
    }

    /** {@code cost × quantity}; the demo gets the same 400 from Postgres when it doesn't fit. */
    private static int multiplyCents(int unitCostCents, int quantity) {
        try {
            return Math.multiplyExact(unitCostCents, quantity);
        } catch (ArithmeticException e) {
            throw new BadRequestException("Number is out of range");
        }
    }

    /** The default description, as the demo's describeLines.ts: "Flower Print x 200, Shipping x 1". */
    static String describe(List<ExpenseLine> lines) {
        String text = lines.stream()
                .map(line -> line.getItemName() + " x " + line.getQuantity())
                .collect(Collectors.joining(", "));
        return text.length() <= DESCRIPTION_MAX ? text : text.substring(0, DESCRIPTION_MAX - 1) + "…";
    }

    private static Set<Integer> itemIds(List<ExpenseInput.Line> lines) {
        return lines.stream()
                .map(ExpenseInput.Line::itemId)
                .filter(Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private static Set<Integer> lineItemIds(List<Expense> expenses) {
        return expenses.stream()
                .flatMap(expense -> expense.getLines().stream())
                .map(ExpenseLine::getItemId)
                .filter(Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }
}
