package ca.jackofalltrades.common.api;

import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.stream.Stream;

/**
 * The channels or tags an Analytics filter chose, as the queries take them: without nulls or
 * repeats, and null, meaning no narrowing, when none are left. The charts and the cards beside
 * them use the same rules, so they always cover the same records.
 */
public final class FilterChoices {

    private FilterChoices() {}

    /** The chosen ids; null for every one. */
    public static List<Integer> ids(Collection<Integer> ids) {
        return ids == null ? null : chosen(ids.stream());
    }

    /** The chosen tags, trimmed, blanks dropped; null for every tag. */
    public static List<String> tags(Collection<String> tags) {
        return tags == null ? null
                : chosen(tags.stream().filter(tag -> tag != null && !tag.isBlank()).map(String::strip));
    }

    private static <T> List<T> chosen(Stream<T> values) {
        List<T> chosen = values.filter(Objects::nonNull).distinct().toList();
        return chosen.isEmpty() ? null : chosen;
    }
}
