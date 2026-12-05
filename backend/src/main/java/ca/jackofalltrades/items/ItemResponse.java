package ca.jackofalltrades.items;

import java.time.Instant;
import java.math.BigDecimal;
import java.util.List;

/** The {@code Item} JSON in contract §3. */
public record ItemResponse(
        Integer id,
        String name,
        int quantity,
        int unitPriceCents,
        String currency,
        BigDecimal originalPrice,
        String originalCurrency,
        List<String> tags,
        String note,
        boolean isPublic,
        BigDecimal width,
        BigDecimal height,
        String sizeUnit,
        int amountSold,
        boolean isActive,
        /** {@code /api/items/7/photo?v=...}, or null when the item has no photo (§3.1). */
        String photoUrl,
        Instant createdAt,
        Instant updatedAt) {

    /** @param photoUpdatedAt when the item's photo last changed; null when it has none */
    static ItemResponse from(Item item, Instant photoUpdatedAt) {
        return new ItemResponse(item.getId(), item.getName(), item.getQuantity(), item.getUnitPriceCents(),
                item.getCurrency(), item.getOriginalPrice(), item.getOriginalCurrency(), List.copyOf(item.getTags()),
                item.getNote(), item.isPublic(), item.getWidth(), item.getHeight(), item.getSizeUnit(),
                item.getAmountSold(), item.isActive(), ItemPhotoResponse.url(item.getId(), photoUpdatedAt),
                item.getCreatedAt(), item.getUpdatedAt());
    }
}
