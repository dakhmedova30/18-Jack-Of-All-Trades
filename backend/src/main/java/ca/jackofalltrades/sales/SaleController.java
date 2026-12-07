package ca.jackofalltrades.sales;

import ca.jackofalltrades.common.api.Ids;
import ca.jackofalltrades.common.api.Paginated;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Sales endpoints (contract §4). No {@code @Validated}, for the reason given on ItemController. */
@Tag(name = "Sales", description = "Recorded sales. Recording one takes the sold quantities out of stock.")
@RestController
@RequestMapping("/api/sales")
public class SaleController {

    private final SaleService saleService;

    public SaleController(SaleService saleService) {
        this.saleService = saleService;
    }

    @GetMapping
    public Paginated<SaleResponse> list(
            @RequestParam(defaultValue = "1")
            @Min(value = 1, message = "Must be at least 1") int page,
            @RequestParam(defaultValue = "10")
            @Min(value = 1, message = "Must be at least 1")
            @Max(value = 100, message = "Must be at most 100") int pageSize,
            @RequestParam(required = false)
            @Size(max = 100, message = "Must be at most 100 characters") String search,
            @RequestParam(defaultValue = "soldAt")
            @Pattern(regexp = "id|soldAt|total|tags|channel",
                    message = "Must be one of id, soldAt, total, tags, channel") String sort,
            @RequestParam(defaultValue = "desc")
            @Pattern(regexp = "asc|desc", message = "Must be one of asc, desc") String order,
            @RequestParam(required = false)
            @Min(value = 1, message = "Must be at least 1") Integer channelId,
            @RequestParam(required = false)
            @Min(value = 1, message = "Must be at least 1") Integer marketId,
            @RequestParam(required = false)
            @Min(value = 1, message = "Must be at least 1") Integer commissionId,
            @RequestParam(required = false)
            @Min(value = 1, message = "Must be at least 1") Integer miscId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        String trimmed = search == null ? null : search.strip();
        SaleFilters filters = new SaleFilters(trimmed == null || trimmed.isEmpty() ? null : trimmed, channelId, from,
                to, marketId, commissionId, miscId);
        return saleService.list(filters, sort, order, page, pageSize);
    }

    /**
     * A literal path, so Spring matches it before {@code /{id}}; "month-summary" is never parsed as an id.
     * This UTC month, or {@code from} to {@code to} (ISO dates, both included) as Analytics chose.
     * {@code channelId}, repeated for several, counts only those channels' sales.
     */
    @GetMapping("/month-summary")
    public SalesMonthSummary monthSummary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false)
            List<@Min(value = 1, message = "Must be at least 1") Integer> channelId) {
        return saleService.summary(from, to, channelId);
    }

    @GetMapping("/{id}")
    public SaleResponse get(@PathVariable String id) {
        return saleService.get(Ids.parse(id, "sale id"));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SaleResponse record(@Valid @RequestBody SaleInput input) {
        return saleService.record(input);
    }

    /** Replaces the whole sale, including all its lines. */
    @PatchMapping("/{id}")
    public SaleResponse replace(@PathVariable String id, @Valid @RequestBody SaleInput input) {
        return saleService.replace(Ids.parse(id, "sale id"), input);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String id) {
        saleService.delete(Ids.parse(id, "sale id"));
    }

    @PostMapping("/bulk-delete")
    public Map<String, Integer> bulkDelete(@Valid @RequestBody BulkDeleteRequest request) {
        return Map.of("deleted", saleService.bulkDelete(request.ids()));
    }
}
