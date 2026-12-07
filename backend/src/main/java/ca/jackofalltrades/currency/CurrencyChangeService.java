package ca.jackofalltrades.currency;

import ca.jackofalltrades.auth.Business;
import ca.jackofalltrades.auth.BusinessRepository;
import ca.jackofalltrades.common.api.BadRequestException;
import ca.jackofalltrades.common.api.NotFoundException;
import ca.jackofalltrades.common.security.CurrentBusiness;
import ca.jackofalltrades.items.Item;
import ca.jackofalltrades.items.ItemRepository;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CurrencyChangeService {

    /** The highest price the item form and API accept (9,999,999.99), as in ItemInput. */
    static final int MAX_PRICE_CENTS = 999_999_999;

    private final BusinessRepository businesses;
    private final ItemRepository items;
    private final ExchangeRateService rates;
    private final CurrentBusiness currentBusiness;
    private final JdbcClient jdbc;
    private final EntityManager entityManager;

    public CurrencyChangeService(
            BusinessRepository businesses,
            ItemRepository items,
            ExchangeRateService rates,
            CurrentBusiness currentBusiness,
            JdbcClient jdbc,
            EntityManager entityManager) {
        this.businesses = businesses;
        this.items = items;
        this.rates = rates;
        this.currentBusiness = currentBusiness;
        this.jdbc = jdbc;
        this.entityManager = entityManager;
    }

    @Transactional(readOnly = true)
    public CurrencyPreview preview(String currency, boolean convertPrices) {
        String target = rates.validateConversionCurrency(currency);
        Business business = findBusiness();
        String source = business.getCurrency();
        ExchangeRateService.LocalRate rate = convertPrices
                ? rates.rateWithDate(source, target)
                : new ExchangeRateService.LocalRate(BigDecimal.ONE, null);
        List<Item> products = items.findAllByBusinessIdOrderByIdAsc(business.getId());
        List<CurrencyPreview.PriceSample> samples = products.stream()
                .limit(3)
                .map(item -> {
                    BigDecimal before = BigDecimal.valueOf(item.getUnitPriceCents(), 2);
                    BigDecimal after = !convertPrices ? before
                            : item.priceBeforeConversionFrom(target)
                                    .map(cents -> BigDecimal.valueOf(cents, 2))
                                    .orElseGet(() -> rates.convert(before, source, target, rate.lookup()));
                    return new CurrencyPreview.PriceSample(item.getId(), item.getName(), before, after);
                })
                .toList();
        return new CurrencyPreview(
                source,
                target,
                source.equals(target) ? 0 : products.size(),
                samples,
                rate.rate(),
                rate.asOfDate(),
                rate.source(),
                rate.asOf(),
                rate.lookup() == null ? null : rate.lookup().notice());
    }

    @Transactional
    public CurrencyChangeResult change(CurrencyChangeRequest request) {
        String target = rates.validateConversionCurrency(request.currency());
        Integer businessId = currentBusiness.id();
        if (Boolean.TRUE.equals(request.convertPrices())) {
            // Look the rate up before taking the row locks below, so a slow exchange-rate service
            // never holds them; the locked lookup then reuses the cached rate.
            String current = findBusiness().getCurrency();
            if (!current.equals(target)) {
                rates.rateWithDate(current, target);
            }
        }
        Business business = businesses.findLockedById(businessId)
                .orElseThrow(() -> new NotFoundException("Business", businessId));
        String source = business.getCurrency();
        ExchangeRateService.LocalRate appliedRate = null;

        if (Boolean.TRUE.equals(request.convertPrices())) {
            List<Item> products = items.findAllLockedByBusinessId(businessId);
            appliedRate = products.isEmpty() || source.equals(target)
                    ? null
                    : rates.rateWithDate(source, target);
            for (Item item : products) {
                if (source.equals(target)) {
                    continue;
                }
                Optional<Integer> restored = item.priceBeforeConversionFrom(target);
                if (restored.isPresent()) {
                    item.convertPrice(restored.get(), target);
                    continue;
                }
                BigDecimal before = BigDecimal.valueOf(item.getUnitPriceCents(), 2);
                BigDecimal converted = rates.convert(before, source, target, appliedRate.lookup());
                BigDecimal cents = converted.movePointRight(2);
                if (cents.compareTo(BigDecimal.valueOf(MAX_PRICE_CENTS)) > 0) {
                    // Nothing is saved: the transaction rolls back every price changed so far.
                    throw new BadRequestException("Converting would put \"" + item.getName()
                            + "\" over the 9,999,999.99 price limit. Lower its price first, or re-label instead.");
                }
                item.convertPrice(cents.intValueExact(), target);
            }
        } else {
            items.findAllLockedByBusinessId(businessId).forEach(item -> item.relabelCurrency(target));
            jdbc.sql("""
                    UPDATE sales s
                    SET currency = :currency,
                        original_currency = :currency,
                        original_amount = COALESCE((
                          SELECT SUM(line.total_cents)
                          FROM sale_items line
                          WHERE line.sale_id = s.id
                        ), 0)::NUMERIC / 100
                    WHERE business_id = :businessId AND currency = :previousCurrency
                    """)
                    .param("currency", target)
                    .param("previousCurrency", source)
                    .param("businessId", businessId)
                    .update();
            jdbc.sql("""
                    UPDATE expenses e
                    SET currency = :currency,
                        original_currency = :currency,
                        original_amount = COALESCE((
                          SELECT SUM(line.total_cents)
                          FROM expense_items line
                          WHERE line.expense_id = e.id
                        ), 0)::NUMERIC / 100
                    WHERE business_id = :businessId AND currency = :previousCurrency
                    """)
                    .param("currency", target)
                    .param("previousCurrency", source)
                    .param("businessId", businessId)
                    .update();
        }

        business.setCurrency(target);
        entityManager.flush();
        return new CurrencyChangeResult(
                business,
                appliedRate == null ? null : appliedRate.rate(),
                appliedRate == null ? null : appliedRate.asOfDate(),
                appliedRate == null ? null : appliedRate.source(),
                appliedRate == null ? null : appliedRate.asOf(),
                appliedRate == null || appliedRate.lookup() == null ? null : appliedRate.lookup().notice());
    }

    private Business findBusiness() {
        return businesses.findById(currentBusiness.id())
                .orElseThrow(() -> new NotFoundException("Business", currentBusiness.id()));
    }

}
