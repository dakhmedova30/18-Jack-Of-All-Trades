package ca.jackofalltrades.items;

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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Inventory endpoints (contract §3).
 *
 * <p>No {@code @Validated} on this class on purpose: without it, Spring MVC's built-in method
 * validation checks the parameter annotations and throws HandlerMethodValidationException,
 * which GlobalExceptionHandler turns into 400 "Validation failed". With {@code @Validated},
 * a different mechanism would throw ConstraintViolationException and the client would get 500.
 */
@Tag(name = "Inventory", description = "Items for sale: stock, prices, tags and public-profile visibility.")
@RestController
@RequestMapping("/api/items")
public class ItemController {

    private final ItemService itemService;

    public ItemController(ItemService itemService) {
        this.itemService = itemService;
    }

    @GetMapping
    public Paginated<ItemResponse> list(
            @RequestParam(defaultValue = "1")
            @Min(value = 1, message = "Must be at least 1") int page,
            @RequestParam(defaultValue = "10")
            @Min(value = 1, message = "Must be at least 1")
            @Max(value = 100, message = "Must be at most 100") int pageSize,
            @RequestParam(required = false)
            @Size(max = 100, message = "Must be at most 100 characters") String search,
            @RequestParam(name = "tag", required = false)
            @Size(max = 50, message = "At most 50 tags")
            List<@Size(max = 30, message = "Must be at most 30 characters") String> tags,
            @RequestParam(defaultValue = "id")
            @Pattern(regexp = "id|name|quantity|unitPriceCents",
                    message = "Must be one of id, name, quantity, unitPriceCents") String sort,
            @RequestParam(defaultValue = "asc")
            @Pattern(regexp = "asc|desc", message = "Must be one of asc, desc") String order) {
        String trimmed = search == null ? null : search.strip();
        List<String> tagFilter = tags == null ? List.of()
                : tags.stream().map(String::strip).filter(tag -> !tag.isEmpty()).distinct().toList();
        return itemService.list(trimmed == null || trimmed.isEmpty() ? null : trimmed, tagFilter, sort, order,
                page, pageSize);
    }

    /** Literal paths, so Spring matches them before {@code /{id}}; they are never parsed as ids. */
    @GetMapping("/insights")
    public InventoryInsights insights(
            // Leave all out for this UTC month; give a number for the last that many days, up to
            // now; or from and to (ISO dates, both included) for the period Analytics chose.
            @RequestParam(required = false)
            @Min(value = 1, message = "Must be at least 1")
            @Max(value = 365, message = "Must be at most 365") Integer days,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            // Repeat for several: only those channels' sales count as selling.
            @RequestParam(required = false)
            List<@Min(value = 1, message = "Must be at least 1") Integer> channelId) {
        return itemService.insights(days, from, to, channelId);
    }

    @GetMapping("/low-stock")
    public LowStock lowStock(
            @RequestParam(defaultValue = "5")
            @Min(value = 1, message = "Must be at least 1")
            @Max(value = 100, message = "Must be at most 100") int limit) {
        return itemService.lowStock(limit);
    }

    /** The tags in use on this business's items, with item counts. */
    @GetMapping("/tags")
    public List<ItemTagCount> tags() {
        return itemService.tagCounts();
    }

    /** Renames a tag on every item that has it. The old name is a query parameter, as it can be any text. */
    @PutMapping("/tags")
    public ItemTagCount renameTag(@RequestParam String name, @Valid @RequestBody ItemTagRequest request) {
        return itemService.renameTag(name, request.name());
    }

    /** Removes a tag from every item that has it; the items themselves stay. */
    @DeleteMapping("/tags")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteTag(@RequestParam String name) {
        itemService.removeTag(name);
    }

    @GetMapping("/{id}")
    public ItemResponse get(@PathVariable String id) {
        return itemService.get(Ids.parse(id, "item id"));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ItemResponse create(@Valid @RequestBody ItemInput input) {
        return itemService.create(input);
    }

    /** Changes only the fields sent (at least one). */
    @PatchMapping("/{id}")
    public ItemResponse update(@PathVariable String id, @Valid @RequestBody ItemUpdate changes) {
        return itemService.update(Ids.parse(id, "item id"), changes);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String id) {
        itemService.delete(Ids.parse(id, "item id"));
    }

    @PostMapping("/bulk-delete")
    public Map<String, Integer> bulkDelete(@Valid @RequestBody BulkDeleteRequest request) {
        return Map.of("deleted", itemService.bulkDelete(request.ids()));
    }

    /** Puts several items on the public profile, or takes them off it. */
    @PostMapping("/bulk-visibility")
    public Map<String, Integer> bulkVisibility(@Valid @RequestBody BulkVisibilityRequest request) {
        return Map.of("updated", itemService.bulkSetPublic(request.ids(), request.isPublic()));
    }
}
