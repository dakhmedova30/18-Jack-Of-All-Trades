package ca.jackofalltrades.common.api;

import java.net.URI;
import java.net.URISyntaxException;

/** Checks web addresses that are shown as links, so only http and https ones are saved. */
public final class WebAddresses {

    private WebAddresses() {}

    /**
     * A web address; "etsy.com/shop/me" becomes "https://etsy.com/shop/me". Empty stays empty.
     * Anything else, such as a {@code javascript:} link, is a 400 naming {@code label}.
     */
    public static String normalize(String value, String label) {
        if (value.isEmpty()) {
            return value;
        }
        String withScheme = value.contains("://") ? value : "https://" + value;
        try {
            URI uri = new URI(withScheme);
            boolean web = "http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme());
            if (web && uri.getHost() != null && uri.getHost().contains(".")) {
                return withScheme;
            }
        } catch (URISyntaxException ignored) {
            // falls through to the error below
        }
        throw new BadRequestException("Enter a valid web address for " + label.toLowerCase());
    }
}
