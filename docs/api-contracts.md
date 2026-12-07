# API Contracts (D2)

The JSON contract between the React client and the backend. It documents **what the TypeScript demo implements**, as it will work once its open branches are merged:

| Branch | Adds | Merged into `claude-demo`? |
| --- | --- | --- |
| `claude-demo` | Items, Sales, Expenses, Analytics `summary` | — (base) |
| `implement-user-login` | Accounts, sessions, all data scoped by `business_id`; since Oct 22 it also includes `merge-ui-mods` and `Minor-UI-updates`, which add sale **channels** (`/api/channels`), **expense tags** (`/api/expense-tags`) and sale and expense **descriptions** | Not yet |
| `merge-ui-mods` | Sorting, `insights`, `low-stock`, `month-summary`, `month-breakdown`, Analytics `inventory` | Not yet |

Each section notes its source branch. Gaps the D2 user stories still need are listed in §8, and a known merge risk is in §9. Source files: `demo/server/src/modules/*/…routes.ts` and `demo/client/src/types.ts`.

**Since D3** the API is the Java backend in `backend/`, and this file is kept up to date with it; the live list of endpoints is also at `/swagger-ui.html`. §4.2 to §4.6 cover the sales pages added after D3 (In-Person Markets, Online Shop, Commissions, Miscellaneous, and Discounts & Charges).

## 1. Rules for every endpoint

- **Base path:** `/api`. Every endpoint except `/api/health` and `/api/auth/*` requires login; without a valid session → `401 "Log in to continue"`.
- **Ownership:** each business only sees and changes its own data. Another business's id behaves like a nonexistent one (`404`, or `400 "Item 7 does not exist"` when referenced in a request body).
- **JSON:** camelCase field names. Money is **integer cents** in fields ending in `Cents` (`1200` = $12.00). Timestamps are ISO-8601 strings; ids are numbers.
- **Status codes:** `POST` creates → `201`; `DELETE` → `204` with an empty body.
- **"This month"** in the summary endpoints means the current **UTC** calendar month up to the end of today, as a `[periodStart, periodEnd)` range. Records dated later in the month (such as an upcoming market's fees) don't count until their day.

### Lists

Query parameters: `page` (≥ 1, default 1), `pageSize` (1–100, default 10), `search` (optional, ≤ 100 characters), plus `sort` and `order` where noted.

```json
{ "data": [], "page": 1, "pageSize": 10, "total": 42, "totalPages": 5 }
```

`totalPages` is at least 1, even when there are no results.

### Errors

Every error response has this shape:

```json
{
  "error": {
    "message": "Validation failed",
    "details": [{ "field": "quantity", "message": "Quantity cannot be negative" }]
  }
}
```

`details` is present only for validation errors. `field` is the path of the bad input, with dots between parts; a sale's second line's quantity is `items.1.quantity`.

| Status | When |
| --- | --- |
| `400` | Invalid input, malformed JSON, a missing required query parameter (`Missing required parameter 'name'`), not enough stock, referenced item doesn't exist, email already registered |
| `401` | Not logged in, or incorrect email or password |
| `404` | Resource or route not found (including another business's id) |
| `409` | A channel (§4.1) or expense tag (§5.1) with that name already exists |
| `503` | Database or exchange rates unavailable |
| `500` | Unexpected error (details are logged, never sent) |

## 2. Accounts: `/api/auth`

*Source: `implement-user-login`.*

One account is one business. Login sets a `jack_session` cookie that the browser sends automatically; there is no token to store.

| Method | Path | Request body | Success | Errors |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/register` | `RegisterInput` | `201` `Business`; logged in | `400` (including `An account with that email already exists`) |
| `POST` | `/api/auth/login` | `LoginInput` | `200` `Business`; logged in | `401` `Incorrect email or password` |
| `POST` | `/api/auth/logout` | — | `204`; cookie cleared | — |
| `GET` | `/api/auth/me` | — | `200` `Business` | `401` `Not logged in` |
| `PATCH` | `/api/auth/me` | `UpdateBusinessInput` | `200` `Business` | `400`, `401` |
| `POST` | `/api/auth/me/currency/preview` | `CurrencyChangeInput` | `200` `CurrencyPreview`; no changes are made | `400`, `401`, `503` |
| `POST` | `/api/auth/me/currency` | `CurrencyChangeInput` | `200` `CurrencyChangeResponse` | `400`, `401`, `503` |
| `GET` | `/api/auth/me/avatar` | — | `200` the image (use as an `<img src>`) | `401`, `404` |
| `PUT` | `/api/auth/me/avatar` | the raw image bytes; `Content-Type` is `image/jpeg`, `image/png` or `image/webp`; at most 512 KB | `200` `Business` | `400`, `401` |
| `DELETE` | `/api/auth/me/avatar` | — | `200` `Business` | `401` |
| `GET` | `/api/auth/me/logo` | — | `200` the image | `401`, `404` |
| `PUT` | `/api/auth/me/logo` | the raw image bytes, same rules as the avatar | `200` `Business` | `400`, `401` |
| `DELETE` | `/api/auth/me/logo` | — | `200` `Business` | `401` |
| `DELETE` | `/api/auth/me` | `DeleteAccountInput` | `204`; the business and all its data are deleted, every session ends | `400` `Incorrect password`, `401` |
| `PUT` | `/api/auth/me/password` | `ChangePasswordInput` | `204`; every other device is logged out | `400` (`Incorrect password`, too short, only spaces, same as current), `401` |
| `GET` | `/api/auth/sessions` | — | `200` `Session[]`, most recently active first | `401` |
| `POST` | `/api/auth/sessions/logout-others` | — | `204`; every session but this one ends | `401` |
| `GET` | `/api/auth/login-activity?limit` | — | `200` `LoginEvent[]`, newest first (`limit` 1 to 50, default 10; the newest 50 are kept) | `401` |
| `PUT` | `/api/auth/me/email` | `ChangeEmailInput` | `200` `Business` | `400` (`Incorrect password`, duplicate email), `401` |

`PATCH /api/auth/me` also returns `409` when `publicSlug` is taken.

```json
// Business (everything from businessType on, except timeZone and currency, is null until set)
{ "id": 1, "name": "Demo Business", "email": "demo@jackofalltrades.test", "businessType": "Candles",
  "country": "Canada", "timeZone": "America/Toronto", "currency": "CAD", "lowStockThreshold": 5,
  "lastLoginAt": "2026-10-29T15:00:00.000Z", "avatarUrl": "/api/auth/me/avatar?v=1761750000000",
  "ownerFirstName": "Allie", "ownerLastName": "Chen", "phone": "+1 (604) 555-0199",
  "addressLine": "12 Main St", "city": "Vancouver", "region": "BC", "postalCode": "V6B 1A1",
  "description": "Hand-poured candles.", "website": "https://alliescandles.ca",
  "instagram": null, "facebook": null, "tiktok": null, "etsy": null, "logoUrl": null, "publicSlug": null,
  "publicEmail": null, "showPhonePublicly": false, "createdAt": "2026-10-21T22:00:00.000Z" }

// UpdateBusinessInput (lowStockThreshold is a whole number from 0 up, default 5): every field optional; a missing field is left alone,
// and "" clears any optional text field (businessType, country, owner name, contact, links).
// phone is digits with + ( ) - . and spaces; website/instagram/facebook/tiktok/etsy are web addresses
// (https:// is added if missing). Text limits: description 300, links 200, address 120.
// currency is changed only through /api/auth/me/currency; including it here returns 400.
// timeZone is an IANA id such as "America/Toronto". publicSlug turns on the public profile (§2.2):
// 3-40 lowercase letters, digits and single hyphens (stored lowercased); "" turns it off;
// one already used by another business is 409 "That public link is already taken".
// publicEmail is a contact email shown on the public profile, separate from the login email
// (a valid email up to 255 characters; "" removes it). showPhonePublicly (boolean, default false)
// shows phone on the public profile. Both are off by default.
{ "name": "Allie's Candles", "businessType": "Candles", "country": "Canada",
  "timeZone": "America/Toronto" }

// CurrencyChangeInput; conversion targets are limited to CAD, USD, EUR, GBP and AUD.
// convertPrices=true converts product prices; false relabels currency codes without changing amounts.
// A conversion that would put any price over 9,999,999.99 is rejected with 400 and changes nothing.
{ "currency": "USD", "convertPrices": true }

// CurrencyPreview (rateDate/source/asOf are null for a label-only preview)
{ "fromCurrency": "CAD", "toCurrency": "USD", "productsAffected": 8,
  "samples": [{ "itemId": 7, "name": "Flower Print", "beforePrice": 12.00, "afterPrice": 8.82 }],
  "rate": 0.735, "rateDate": "2026-10-29", "source": "LIVE",
  "asOf": "2026-10-29T00:00:00Z", "notice": null }

// CurrencyChangeResponse; rate metadata is null for a label-only change.
{ "business": { "id": 1, "currency": "USD" }, "rate": 0.735,
  "rateDate": "2026-10-29", "source": "LIVE", "asOf": "2026-10-29T00:00:00Z",
  "notice": null }

// source is LIVE (fresh API response), CACHED (still-valid response), STALE
// (last successful response after refresh failure), or FALLBACK (bundled snapshot).
// Currency previews include source/asOf so the client can warn for STALE and FALLBACK rates.

// ChangeEmailInput
{ "email": "new@example.com", "currentPassword": "correct-horse" }

// DeleteAccountInput: permanent, and the whole business goes with it
{ "currentPassword": "correct-horse" }

// ChangePasswordInput (newPassword follows the registration rules: 8 to 200 characters)
{ "currentPassword": "correct-horse", "newPassword": "a-new-password" }

// Session (userAgent is null for sessions started before this was recorded)
{ "userAgent": "Mozilla/5.0 ...", "createdAt": "2026-10-29T15:00:00Z", "lastActiveAt": "2026-10-29T16:20:00Z", "current": true }

// LoginEvent
{ "at": "2026-10-29T15:00:00Z", "userAgent": "Mozilla/5.0 ..." }

// RegisterInput
{ "name": "Allie's Prints", "email": "allie@example.com", "password": "correct-horse" }

// LoginInput
{ "email": "allie@example.com", "password": "correct-horse" }
```

| Field | Rules |
| --- | --- |
| `name` | Business name; required; 1–120 characters, trimmed |
| `email` | Required; valid address; ≤ 255 characters; trimmed and lowercased |
| `password` | Register: 8–200 characters, not only spaces (`Password can't be only spaces`). Login: 1–200 characters |

**New businesses** start with four channels (§4.1): `In person`, `Online`, `Commission`, `Misc`; and five expense tags (§5.1): `supplier`, `supplies`, `rent`, `utilities`, `market`.

**Session:** stored in the database (`sessions` table) and valid for **30 days**. The cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` over HTTPS. There is no separate CSRF token; `SameSite=Lax` keeps other sites from sending requests with the cookie.

**Client flow:** on startup, call `GET /api/auth/me`: `200` → show the app; `401` → show the login page. Any later `401` → go to the login page.

**Demo account** (created by the seeder): `demo@jackofalltrades.test` / `ChangeMe123!`.

## 2.1 Notifications: `/api/notifications`

The alerts that apply right now. They are worked out on request from the business's data and its settings, so nothing is stored per alert; the app decides what to show as dismissed.

| Method | Path | Request body | Success |
| --- | --- | --- | --- |
| `GET` | `/api/notifications` | — | `200` `Alert[]` |
| `GET` | `/api/notifications/settings` | — | `200` `NotificationSettings` (the defaults until saved) |
| `PUT` | `/api/notifications/settings` | `NotificationSettings` (every field required) | `200` `NotificationSettings`; `400` for a number out of range |

```json
// Alert. type is low-stock, out-of-stock, no-sales, expense-spike or new-device.
// fingerprint changes when the alert's situation does. userAgent is only set for new-device.
{ "type": "low-stock", "fingerprint": "1a2b3c", "title": "Low stock",
  "message": "2 items are down to 5 or fewer: Candle (2), Soap (4)",
  "link": "/inventory", "userAgent": null, "at": null }

// NotificationSettings (defaults: all true, 3 days, 20 percent)
{ "lowStock": true, "outOfStock": true, "newDevice": true,
  "noSales": true, "noSalesDays": 3, "expenseSpike": true, "expenseSpikePercent": 20 }
```

| Alert | Shows when |
| --- | --- |
| `low-stock` | An item has 1 up to `lowStockThreshold` in stock (the business's own number, set on `PATCH /api/auth/me`) |
| `out-of-stock` | An item has 0 in stock |
| `no-sales` | The last sale is more than `noSalesDays` (1 to 365) old; or there are no sales and the account is older than that |
| `expense-spike` | This UTC month's expenses so far exceed last month's whole total by more than `expenseSpikePercent` (1 to 1000) |
| `new-device` | In the last 7 days, a login from a browser never used before (not the account's first login, and not the requesting browser) |

## 2.2 Public profile: `/api/public` (D1's US3/US4)

A page customers can read **without logging in**: the business's public details and the items it marks `isPublic`. It is off until the owner sets `publicSlug` on `PATCH /api/auth/me`; the app shows it at `/p/{slug}`.

| Method | Path | Request body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET` | `/api/public/businesses/{slug}` | — | `200` `PublicProfile` | `404` `Public profile {slug} not found` |
| `GET` | `/api/public/businesses/{slug}/logo` | — | `200` the image (publicly cacheable) | `404` |
| `GET` | `/api/public/businesses/{slug}/items/{itemId}/photo` | — | `200` the item's photo (publicly cacheable) | `404` if the item isn't public, has no photo, or isn't this business's |

- The slug is matched case-insensitively. An unknown slug and a turned-off profile give the **same** `404`, so nobody can tell whether a business exists.
- `PublicProfile` is an allowlist: the login email, street address, postal code, owner name and login times are never sent, nor are item quantities, notes or tags. `inStock` is `quantity > 0`.
- Contact details are opt-in: `email` is the business's `publicEmail` (never the login email), and `phone` is `null` unless `showPhonePublicly` is on. Both are `null` by default.
- Items are only this business's `isPublic` items, sorted by name. An item's `photoUrl` is `null` when it has no photo (§3.1).

```json
// PublicProfile
{ "slug": "alliescandles", "name": "Allie's Candles", "description": "Hand-poured candles.",
  "city": "Vancouver", "region": "BC", "currency": "CAD", "email": "hello@alliescandles.ca",
  "phone": null, "website": "https://alliescandles.ca",
  "instagram": null, "facebook": null, "tiktok": null, "etsy": null,
  "logoUrl": "/api/public/businesses/alliescandles/logo?v=1761750000000",
  "items": [{ "id": 7, "name": "Lavender Candle", "unitPriceCents": 1800, "inStock": true,
               "photoUrl": "/api/public/businesses/alliescandles/items/7/photo?v=1761750000000" }] }
```

## 3. Inventory: `/api/items` (US2)

*Source: `claude-demo`; sorting, `insights` and `low-stock` from `merge-ui-mods`.*

| Method | Path | Request body | Success |
| --- | --- | --- | --- |
| `GET` | `/api/items?page&pageSize&search&sort&order` | — | `200` `Paginated<Item>` |
| `GET` | `/api/items/insights` | query: `days` (optional, 1–365), or `from` and `to` (optional dates, both included); `channelId` (optional, repeatable) | `200` `InventoryInsights` |
| `GET` | `/api/items/low-stock?limit` | — | `200` `LowStock` |
| `GET` | `/api/items/tags` | — | `200` `{ name, itemCount }[]`, the tags in use, most used first |
| `PUT` | `/api/items/tags?name=Old` | `{ "name": "New" }` | `200` `{ name, itemCount }`; renames the tag on every item that has it (an item that already has `New` just loses `Old`), and on discounts that apply to `Old`. Renaming onto an existing tag merges the two, so the discounts for `Old` then apply to the items tagged `New` as well. Renaming a tag to its own name changes nothing. `400` invalid name (same rules as an item tag); `404` no item has `Old` |
| `DELETE` | `/api/items/tags?name=Old` | — | `204`; removes the tag from every item that has it (the items stay). Discounts for it keep the tag and apply again once an item has it. `404` no item has it |
| `GET` | `/api/items/{id}` | — | `200` `Item` |
| `POST` | `/api/items` | `ItemInput` | `201` `Item` |
| `PATCH` | `/api/items/{id}` | Partial `ItemInput` (at least one field) | `200` `Item` |
| `DELETE` | `/api/items/{id}` | — | `204` |
| `POST` | `/api/items/bulk-delete` | `{ "ids": [1, 2] }` (1–100 ids) | `200` `{ "deleted": 2 }` |
| `POST` | `/api/items/bulk-visibility` | `{ "ids": [1, 2], "isPublic": true }` (1–100 ids) | `200` `{ "updated": 2 }`; shows the items on the public profile (§2.2), or hides them with `false`. Skips ids that don't exist or aren't yours; `updated` counts only your items |

- **List:** `search` matches the name or tags, case-insensitive. `sort` is `id` (default), `name`, `quantity` or `unitPriceCents`; `order` is `asc` (default) or `desc`.
- **Tag filter** (optional, combined with `search`): repeat `tag` to keep items that have any of those tags, e.g. `?tag=stickers&tag=prints`. Tags match exactly, as `GET /api/items/tags` names them; blank values are ignored. At most 50 `tag` values, each at most 30 characters.
- **`low-stock`:** items with quantity **≤ 5**. `limit` is 1–100 (default 5) and only caps the list; `count` covers every low item.

```json
// Item
{
  "id": 7, "name": "Flower Print", "quantity": 10, "unitPriceCents": 1200,
  "currency": "CAD", "originalPrice": 12.00, "originalCurrency": "CAD",
  "tags": ["print"], "note": "", "isPublic": false,
  "photoUrl": "/api/items/7/photo?v=1761750000000",
  "createdAt": "2026-10-19T20:00:00.000Z", "updatedAt": "2026-10-19T20:00:00.000Z"
}

// ItemInput (isPublic is optional, default false: shown on the public profile, §2.2)
{ "name": "Flower Print", "quantity": 10, "unitPriceCents": 1200, "tags": ["print"], "note": "", "isPublic": false }

// InventoryInsights: stock value at selling price, the period's top 3 sellers, the item that
// sold the fewest units in it (null if nothing sold; ties go to less revenue, then the later
// name), every in-stock item (quantity > 0) with no sales in it, by name, and what those are
// worth at selling price (notSellingValueCents, part of stockValueCents). The period is this
// UTC month; with ?days=N the last N days up to now; or with ?from&to those whole UTC days, both
// included (the same rules and 400s as the Analytics trends; days with from/to is a 400 too).
// periodStart/periodEnd give it. channelId, repeatable, counts only those channels' sales as
// selling (the sellers and notSelling), as Sales Analytics' channel filter chose; stock value
// doesn't depend on channels.
{
  "stockValueCents": 482000, "totalUnits": 310,
  "periodStart": "2026-10-01T00:00:00.000Z", "periodEnd": "2026-11-01T00:00:00.000Z",
  "bestSellers": [{ "id": 7, "name": "Flower Print", "unitsSold": 14, "revenueCents": 16800 }],
  "worstSeller": { "id": 9, "name": "Keychain", "unitsSold": 1, "revenueCents": 800 },
  "notSelling": [{ "id": 12, "name": "Linen Tote", "quantity": 6 }],
  "notSellingValueCents": 21000
}

// LowStock
{ "count": 3, "threshold": 5, "items": [{ "id": 9, "name": "Flower Keychain", "quantity": 1 }] }
```

| `ItemInput` field | Rules |
| --- | --- |
| `name` | Required on create; 1–120 characters, trimmed |
| `quantity` | Required on create; whole number from 0 to 1,000,000 |
| `unitPriceCents` | Required on create; whole number from 0 to 999,999,999 cents ($0.00–$9,999,999.99) |
| `tags` | Optional; ≤ 10 tags, each 1–30 characters of letters and numbers (any language), spaces and `& - _ / # : ' ’ . + % ( ) !`, never a comma (the item form separates tags with commas); duplicates removed; default `[]` |
| `note` | Optional; ≤ 1000 characters; default `""` |

Items used by sales can't be deleted; deactivate them instead. Sale lines retain their item references and names.

### 3.1 Item photos: `/api/items/{id}/photo`

One photo per item, with the same upload rules as the profile picture (§2). Items on the public profile show theirs there (§2.2).

| Method | Path | Request body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET` | `/api/items/{id}/photo` | — | `200` the image (use as an `<img src>`) | `401`, `404` no item or no photo |
| `PUT` | `/api/items/{id}/photo` | the raw image bytes; `Content-Type` is `image/jpeg`, `image/png` or `image/webp`; at most 512 KB | `200` `{ "photoUrl": "/api/items/7/photo?v=1761750000000" }`; replaces any earlier photo | `400`, `401`, `404` |
| `DELETE` | `/api/items/{id}/photo` | — | `200` `{ "photoUrl": null }`, also when there was no photo | `401`, `404` no item |

- `?v=` changes whenever the photo does, so the image can be cached and a new one still shows right away.
- Every `Item` (list, get, create, update) has the same `photoUrl`, or `null` when it has no photo. Creating an item never sets one: the app saves the item, then `PUT`s its photo.
- Deleting the item deletes its photo.

## 4. Sales: `/api/sales` (US1)

*Source: `claude-demo`; sorting and `month-summary` from `merge-ui-mods`; channel and description from `implement-user-login` (Oct 22).*

| Method | Path | Request body | Success |
| --- | --- | --- | --- |
| `GET` | `/api/sales?page&pageSize&search&sort&order&channelId&marketId&commissionId&miscId&from&to` | — | `200` `Paginated<Sale>` |
| `GET` | `/api/sales/month-summary?from&to&channelId` | — | `200` `SalesMonthSummary` |
| `GET` | `/api/sales/{id}` | — | `200` `Sale` |
| `POST` | `/api/sales` | `SaleInput` | `201` `Sale` |
| `PATCH` | `/api/sales/{id}` | `SaleInput`: **replaces** the whole sale, including all lines | `200` `Sale` |
| `DELETE` | `/api/sales/{id}` | — | `204` |
| `POST` | `/api/sales/bulk-delete` | `{ "ids": [1, 2] }` (1–100 ids) | `200` `{ "deleted": 2 }` |

- **List:** `search` matches tags, the description, the channel's name, or item names on the sale's lines. `sort` is `soldAt` (default), `id`, `total`, `tags` (first tag) or `channel` (channel name); `order` is `desc` (default) or `asc`. Sorting by `tags` or `channel` ignores case; untagged sales go last either way.
- **Filters** (all optional, combined with each other and with `search`): `channelId` keeps one channel's sales (another business's channel matches nothing). `marketId`, `commissionId` and `miscId` keep the sales of one market (§4.2), commission (§4.4) or miscellaneous group (§4.5); the detail pages use them. `from` and `to` are dates (`2026-10-01`) and both ends are inclusive whole UTC days, as the app displays dates; either may be given alone. `400 'from' must be on or before 'to'` for a backwards range, `400 Invalid value for 'from'` for a value that isn't a real date, `400 'from' must be a date between the years 1 and 9999` outside those years, and a validation error on `channelId` below 1.
- **`month-summary`:** this UTC month, or with `from` and `to` (dates, both included, whole UTC days) the period Sales Analytics' date filter chose. Give both or neither (`400 Give both 'from' and 'to', or neither`); `400 'from' must be on or before 'to'`; `400 The period must be shorter than 100 years`; `400 Invalid value for 'from'` for a value that isn't a date. `channelId`, repeatable, counts only those channels' sales, as Sales Analytics' channel filter chose (as in `sales-trends`, §6); a validation error below 1.

```json
// Sale
{
  "id": 42,
  "soldAt": "2026-10-18T19:30:00.000Z",
  "channel": { "id": 1, "name": "In person" },
  "description": "Flower Print x 2, Flower Keychain x 1",
  "tags": ["market"],
  "currency": "CAD", "originalAmount": 35.00, "originalCurrency": "CAD",
  "totalCents": 3500,
  "items": [
    { "id": 101, "itemId": 7, "itemName": "Flower Print", "quantity": 2, "unitPriceCents": 1200, "totalCents": 2400,
      "kind": "ITEM", "isFree": false, "isTrade": false, "discountId": null },
    { "id": 102, "itemId": 9, "itemName": "Flower Keychain", "quantity": 1, "unitPriceCents": 1100, "totalCents": 1100,
      "kind": "ITEM", "isFree": false, "isTrade": false, "discountId": null }
  ],
  "marketId": null, "commissionId": null, "miscId": null,
  "createdAt": "2026-10-18T19:31:02.000Z",
  "updatedAt": "2026-10-18T19:31:02.000Z"
}

// SaleInput
{ "soldAt": "2026-10-18T15:30:00-04:00", "channelId": 1, "description": "", "tags": ["market"], "items": [{ "itemId": 7, "quantity": 2 }, { "itemId": 9, "quantity": 1 }] }

// SaleInput for a market sale with a discount, a free item and a tip
{ "soldAt": "2026-10-18T15:30:00-04:00", "channelId": 1, "marketId": 3, "discountIds": [2], "tipCents": 500,
  "items": [{ "itemId": 7, "quantity": 3 }, { "itemId": 9, "quantity": 1, "isFree": true }] }

// SalesMonthSummary
{
  "periodStart": "2026-10-01T00:00:00.000Z", "periodEnd": "2026-11-01T00:00:00.000Z",
  "saleCount": 41, "revenueCents": 95000, "averageSaleCents": 2317,
  "largestSale": { "id": 42, "soldAt": "2026-10-18T19:30:00.000Z", "totalCents": 8800 }
}
```

For both sale and expense responses, `totalCents` is in the current account currency.
The `items` line amounts remain in the record's stored currency, named by `originalCurrency`.
`originalAmount` is the recorded amount before any currency relabeling. Monthly, analytics,
inventory-insight, and notification totals convert each source-currency subtotal once.
Conversions use the **current** exchange rate, not the rate when the sale or expense was
recorded, so after a currency change past totals shift slightly as rates update. Sorting the
sales list by `total` still compares the stored amounts, so it can be out of order when sales
were recorded in different currencies.

| `SaleInput` field | Rules |
| --- | --- |
| `soldAt` | Required; ISO-8601 timestamp with an offset, no more than a year from today (UTC): `Date can't be more than a year from today` |
| `channelId` | Required; one of your channels (§4.1) |
| `description` | Optional; ≤ 200 characters, trimmed; default `""`. Blank → the server writes it from the lines: `"Flower Print x 2, Flower Keychain x 1"` (cut to 200 characters with `…`) |
| `tags` | As for items; default `[]` |
| `items` | Up to 50 lines; each `quantity` is 1–1,000,000 and the total across lines is at most 100,000. Empty only when `tipCents` is provided. Inventory lines use one of your `itemId`s. A Miscellaneous sale may also include a one-time line with `itemId: null`, `itemName` and `unitPriceCents` (unless free or trade) |
| `items[].unitPriceCents` | Optional; overrides the item's price for this sale (0–999,999,999) |
| `items[].isFree`, `items[].isTrade` | Optional; a free or traded line takes stock but brings in no money (`unitPriceCents` 0) and gets no discount |
| `marketId`, `commissionId`, `miscId` | Optional; one of your markets (§4.2), commissions (§4.4) or miscellaneous groups (§4.5). At most one of the three: `400 A sale can belong to only one market, commission, or miscellaneous group`; one that isn't yours → `400 Market 3 does not exist` |
| `currency` | Optional; `CAD`, `USD`, `EUR`, `GBP` or `AUD`. Defaults to the sale's current currency, or the account's for a new sale. Item prices are converted into it |
| `tipCents` | Optional; 1–999,999,999. Added as a `TIP` line |
| `discountIds` | Optional; up to 10 of your discounts and charges (§4.6), each at most once. Each becomes a `DISCOUNT` (negative) or `CHARGE` line |
| `keptAdjustmentIds` | Optional, edits only (`400 Only an edit can keep a deleted discount or charge`); ids of this sale's `DISCOUNT` or `CHARGE` lines whose discount was deleted, kept at their saved amount (see Behavior). With `discountIds`, at most 10 in all: `400 At most 10 discounts or charges` |

**Behavior:**
- A `channelId` that isn't one of yours → `400 Channel 3 does not exist`. It's checked before the lines.
- An `itemId` that isn't one of yours → `400 Item 7 does not exist`.
- Each line's price is the item's **current** `unitPriceCents` (converted to the sale's currency if needed), unless the line gives its own; it is copied into the sale, so later price changes don't affect past sales. Editing a sale keeps the prices it already had, unless its currency changes.
- A sale's lines have a `kind`: `ITEM` (sold items and one-time lines), `DISCOUNT`, `CHARGE` or `TIP`. Discounts are worked out on the paid `ITEM` lines whose item has the discount's `appliesTo` tag (all of them when it has none), in the order given; together, discounts never take off more than the paid items' total. A deleted discount leaves past sales as they were (`discountId` becomes `null`).
- One-time lines are allowed when `miscId` is set. After the group is deleted, existing one-time lines can still be edited without increasing their quantity; they retain their name and price in sale history and do not change inventory.
- Existing inactive items can remain on an edited sale, including free or trade lines, but their total quantity cannot increase.
- Market and commission `revenueCents` include tips; `tipsCents` also reports them separately, and profit is revenue less expenses. Commission and Miscellaneous records include a `receivedOn` date; create requests that omit it default to the current date, while updates that omit it preserve the stored date. A commission deadline cannot precede that date.
- `totalCents` (line and sale) is calculated by the server.
- Discounts cannot reduce the item subtotal below zero; a repeated ID in `discountIds` is rejected. On a discount or charge line, `unitPriceCents` is the full amount and `totalCents` the part that applies, which is less only for a kept deleted discount that the items can't cover.
- Editing a sale recalculates its `discountIds` from the library. A discount or charge line whose discount was since deleted (`discountId: null`) can't be recalculated, so list its line `id` in `keptAdjustmentIds` to keep it at its saved amount (converted if the sale's currency changes); lines left out are removed. A kept discount never loses its full amount: if the items can't cover it, less of it applies and the rest applies again once they can. Another line of the sale → `400 Line 12 is not a deleted discount or charge on this sale`. Line ids change on every save, so an id that's no longer on the sale → `409 This sale changed since you opened it. Reload it and try again.`
- Recording a sale decreases stock; editing restores the old lines and applies the new ones; deleting restores stock.
- Not enough stock → `400 Not enough stock for "Flower Print" (have 1, need 2)`, and nothing is saved.
- `largestSale` is `null` in a month with no sales; `averageSaleCents` is then `0`.
- `bulk-delete` skips ids that don't exist or aren't yours; `deleted` counts only the sales actually deleted.

### 4.1 Channels: `/api/channels` (US1)

*Source: `implement-user-login` (Oct 22).* Where a sale happened. Each business has its own list and can add to it.

| Method | Path | Request body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET` | `/api/channels` | — | `200` `Channel[]`, oldest first (not paginated) | — |
| `POST` | `/api/channels` | `{ "name": "Etsy" }` | `201` `Channel` | `400` invalid name; `409 Channel "Etsy" already exists` |
| `PUT` | `/api/channels/{id}` | `{ "name": "Etsy" }` (rename) | `200` `Channel` | `400`; `404`; `409` the name is taken (changing only the capitalisation is fine) |
| `PUT` | `/api/channels/{id}/online` | — | `200` `Channel`; designate the channel used by Online Shop | `404` if the channel is not yours |
| `DELETE` | `/api/channels/{id}` | — | `204` | `404`; `409 Channel "Online" is used by 3 sales, so it can't be deleted. Rename it instead.` |

```json
// Channel
{ "id": 5, "name": "Etsy", "isOnline": true }
```

- `name`: required; 1–40 characters, trimmed. Names are unique per business, **ignoring case** (`etsy` conflicts with `Etsy`).
- New businesses start with `In person`, `Online`, `Commission` and `Misc`.
- The Online Shop uses the designated channel ID, so renaming it preserves its sales. Existing accounts whose channel was renamed before this update can choose it in Settings > Preferences. Changing the designation changes which historical sales appear in the shop.

### 4.2 In-Person Markets: `/api/markets`

Markets the business applied to or attended. A market's sales are ordinary sales with its `marketId` (§4), recorded on the "In person" channel by the app.

| Method | Path | Request body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET` | `/api/markets` | — | `200` `Market[]`, newest year first, then by start date (not paginated) | — |
| `GET` | `/api/markets/{id}` | — | `200` `Market` | `404 Market 3 not found` |
| `POST` | `/api/markets` | `MarketInput` | `201` `Market` | `400` |
| `PATCH` | `/api/markets/{id}` | `MarketInput`: **replaces** the whole market | `200` `Market` | `400`; `404` |
| `DELETE` | `/api/markets/{id}` | — | `204`; also deletes its sales, putting their stock back | `404` |
| `POST` | `/api/markets/bulk-delete` | `{ "ids": [1, 2] }` (1–100 ids) | `200` `{ "deleted": 2 }`; skips ids that aren't yours | `400` |

```json
// Market: every amount in the market's own currency
{
  "id": 3, "name": "Community Craft Fair", "startDate": "2026-11-17", "endDate": "2026-11-17",
  "location": "Community Centre, Toronto", "tableFeeCents": 6000, "extraExpensesCents": 1500,
  "currency": "CAD", "website": null, "status": "ACCEPTED", "going": "YES", "tags": ["craft fair"],
  "expensesCents": 7500, "revenueCents": 9200, "tipsCents": 500, "salesCount": 3, "profitCents": 1700,
  "createdAt": "2026-11-01T14:00:00Z", "updatedAt": "2026-11-01T14:00:00Z"
}
```

| `MarketInput` field | Rules |
| --- | --- |
| `name` | Required; ≤ 120 characters, trimmed |
| `startDate`, `endDate` | Required dates (`2026-11-17`); `endDate` on or after `startDate`, else `400 End date can't be before the start date` |
| `location` | Optional; ≤ 200 characters; default `""` |
| `tableFeeCents`, `extraExpensesCents` | Required; 0–999,999,999 |
| `currency` | Required; `CAD`, `USD`, `EUR`, `GBP` or `AUD` |
| `website` | Optional; ≤ 300 characters; blank → `null`. An http or https address (`fair.example.com` is saved as `https://fair.example.com`); anything else → `400 Enter a valid web address for website` |
| `status` | Required; `PENDING`, `ACCEPTED`, `WAITLISTED` or `REJECTED` (the application) |
| `going` | Required; `PENDING`, `YES` or `NO` |
| `tags` | As for items |

- `expensesCents` is the table fee plus extra expenses. `revenueCents` is the sum of the market's sales (tips included), converted to the market's currency; `tipsCents` is the tips alone; `salesCount` doesn't count tip-only sales. `profitCents` = `revenueCents − expensesCents`.

### 4.3 Online Shop: `/api/online-shop`

The shop's sales are ordinary sales on the channel chosen as the Online Shop channel (§4.1) with no market. Months aren't stored: they are grouped from those sales and the shop's expenses.

| Method | Path | Request body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET` | `/api/online-shop/months?currency=CAD` | — | `200` `OnlineMonth[]`, newest first | `400` an unknown currency |
| `POST` | `/api/online-shop/months/bulk-delete` | `{ "months": ["2026-10"] }` (1–100) | `200` `{ "deleted": 5 }`, the number of sales and expenses deleted | `400 Month must look like 2026-05` |
| `GET` | `/api/online-shop/expenses?month=2026-10` | — | `200` `OnlineExpense[]`, newest first; every month without `month` | `400` |
| `POST` | `/api/online-shop/expenses` | `OnlineExpenseInput` | `201` `OnlineExpense` | `400` |
| `PATCH` | `/api/online-shop/expenses/{id}` | `OnlineExpenseInput`: **replaces** the entry | `200` `OnlineExpense` | `400`; `404 Online expense 4 not found` |
| `DELETE` | `/api/online-shop/expenses/{id}` | — | `204` | `404` |
| `POST` | `/api/online-shop/expenses/bulk-delete` | `{ "ids": [1, 2] }` (1–100 ids) | `200` `{ "deleted": 2 }` | `400` |

```json
// OnlineMonth: every amount converted to the requested currency (default CAD)
{ "month": "2026-11", "salesCount": 5, "expensesCents": 2890, "revenueCents": 10500, "profitCents": 7610, "currency": "CAD" }

// OnlineExpense
{ "id": 4, "spentOn": "2026-11-17", "description": "Shipping supplies", "category": "shipping", "amountCents": 2250,
  "currency": "CAD", "tags": [], "createdAt": "2026-11-17T15:00:00Z", "updatedAt": "2026-11-17T15:00:00Z" }

// OnlineExpenseInput
{ "spentOn": "2026-11-17", "description": "Shipping supplies", "category": "shipping", "amountCents": 2250, "currency": "CAD", "tags": [] }
```

- `OnlineExpenseInput`: `spentOn` (date, no more than a year from today, as a sale's `soldAt`) and `amountCents` (0–999,999,999) and `currency` are required; `description` ≤ 200 and `category` ≤ 60 characters, default `""`; `tags` as for items.
- Deleting a month deletes that month's online sales (putting their stock back) and online expenses. Months are UTC calendar months.

### 4.4 Commissions: `/api/commissions`

Custom orders, each with its own sales (sales with its `commissionId`, §4) and expenses.

| Method | Path | Request body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET` | `/api/commissions` | — | `200` `Commission[]`, soonest deadline first | — |
| `GET` | `/api/commissions/{id}` | — | `200` `Commission` | `404 Commission 2 not found` |
| `POST` | `/api/commissions` | `CommissionInput` | `201` `Commission` | `400` |
| `PATCH` | `/api/commissions/{id}` | `CommissionInput`: **replaces** it | `200` `Commission` | `400`; `404` |
| `DELETE` | `/api/commissions/{id}` | — | `204` | `404` |
| `POST` | `/api/commissions/bulk-delete` | `{ "ids": [1, 2] }` (1–100 ids) | `200` `{ "deleted": 2 }` | `400` |
| `GET` | `/api/commissions/{id}/expenses` | — | `200` `CommissionExpense[]`, newest first | `404` |
| `POST` | `/api/commissions/{id}/expenses` | `CommissionExpenseInput` | `201` `CommissionExpense` | `400`; `404` |
| `PATCH` | `/api/commissions/{id}/expenses/{expenseId}` | `CommissionExpenseInput` | `200` `CommissionExpense` | `400`; `404` |
| `DELETE` | `/api/commissions/{id}/expenses/{expenseId}` | — | `204` | `404` |
| `POST` | `/api/commissions/{id}/expenses/bulk-delete` | `{ "ids": [1, 2] }` | `200` `{ "deleted": 2 }` | `400`; `404` |
| `GET` | `/api/commissions/expenses/unassigned` | — | `200` `CommissionExpense[]` whose commission was deleted | — |
| `DELETE` | `/api/commissions/expenses/unassigned/{expenseId}` | — | `204` | `404` |
| `POST` | `/api/commissions/expenses/unassigned/bulk-delete` | `{ "ids": [1, 2] }` | `200` `{ "deleted": 2 }` | `400` |

```json
// Commission: amounts in the account's currency
{
  "id": 2, "name": "Pet portrait for Sam", "contact": "sam@example.com",
  "request": "Watercolour portrait of a golden retriever, 8x10", "receivedOn": "2026-11-07", "deadline": "2026-11-27",
  "tags": ["portrait"], "salesCount": 1, "expensesCents": 1800, "revenueCents": 8500, "tipsCents": 0, "profitCents": 6700,
  "currency": "CAD", "createdAt": "2026-11-07T15:00:00Z", "updatedAt": "2026-11-07T15:00:00Z"
}

// CommissionExpense (commissionId is null once its commission is deleted)
{ "id": 9, "commissionId": 2, "spentOn": "2026-11-09", "description": "Watercolour paper", "category": "supplies",
  "amountCents": 1800, "currency": "CAD", "tags": [], "createdAt": "2026-11-09T15:00:00Z", "updatedAt": "2026-11-09T15:00:00Z" }
```

| `CommissionInput` field | Rules |
| --- | --- |
| `name` | Required; ≤ 120 characters |
| `contact` | Optional; ≤ 200 characters; default `""` |
| `request` | Optional; ≤ 1000 characters; default `""` |
| `receivedOn` | Optional date; defaults to today when creating, and stays as it was when updating |
| `deadline` | Required date, on or after `receivedOn`: `400 Deadline must be on or after the received date` |
| `tags` | As for items |

- `CommissionExpenseInput` has the same fields and rules as `OnlineExpenseInput` (§4.3).
- Deleting a commission keeps its sales and expenses: the sales lose their `commissionId`, and the expenses move to the unassigned list.

### 4.5 Miscellaneous: `/api/miscellaneous`

Groups for sales that don't belong to a market, the Online Shop or a commission, such as a clear-out sale. Only these sales may include one-time items that aren't in Inventory (§4).

The endpoints match Commissions (§4.4), with `/api/miscellaneous` in place of `/api/commissions` and `{miscId}` in place of `{id}`: list (by name), get, create, replace, delete, bulk-delete, the group's expenses, and the unassigned expenses. Not found → `404 Miscellaneous record 1 not found`.

```json
// Miscellaneous: amounts in the account's currency
{ "id": 1, "name": "Studio clear-out sale", "receivedOn": "2026-11-28", "tags": ["clear-out"], "salesCount": 1,
  "expensesCents": 1000, "revenueCents": 3100, "profitCents": 2100, "currency": "CAD",
  "createdAt": "2026-11-28T15:00:00Z", "updatedAt": "2026-11-28T15:00:00Z" }

// MiscellaneousInput
{ "name": "Studio clear-out sale", "receivedOn": "2026-11-28", "tags": ["clear-out"] }
```

- `name` is required (≤ 120 characters); `receivedOn` works as for commissions.
- A group's expenses (`MiscExpense`) look like `CommissionExpense` with `miscId` in place of `commissionId`, and take the same input.
- Deleting a group keeps its sales and expenses, as for commissions.

### 4.6 Discounts & Charges: `/api/discounts`

A library of discounts and charges that market and miscellaneous sales can apply by id (`discountIds`, §4).

| Method | Path | Request body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET` | `/api/discounts` | — | `200` `Discount[]`, by kind, then name | — |
| `GET` | `/api/discounts/applies-to` | — | `200` `string[]`: the item tags in use, for the "Applicable to" choice | — |
| `GET` | `/api/discounts/{id}` | — | `200` `Discount` | `404 Discount 2 not found` |
| `POST` | `/api/discounts` | `DiscountInput` | `201` `Discount` | `400` |
| `PATCH` | `/api/discounts/{id}` | `DiscountInput`: **replaces** it | `200` `Discount` | `400`; `404` |
| `DELETE` | `/api/discounts/{id}` | — | `204`; past sales keep their discount lines | `404` |
| `POST` | `/api/discounts/bulk-delete` | `{ "ids": [1, 2] }` (1–100 ids) | `200` `{ "deleted": 2 }` | `400` |

```json
// Discount: buy 2 prints, get the 3rd free
{ "id": 1, "name": "Buy 2 prints, get 1 free", "appliesTo": "prints", "kind": "PRESET", "isCharge": false,
  "valueType": "PERCENT", "value": 100, "buyCount": 2, "getCount": 1, "tiers": [], "currency": "CAD",
  "createdAt": "2026-11-01T15:00:00Z", "updatedAt": "2026-11-01T15:00:00Z" }

// Discount: price breaks on cards
{ "id": 2, "name": "Card bundle", "appliesTo": "cards", "kind": "PER_AMOUNT", "isCharge": false,
  "valueType": null, "value": null, "buyCount": null, "getCount": null,
  "tiers": [{ "count": 3, "priceCents": 1200 }, { "count": 5, "priceCents": 2000 }], "currency": "CAD", "…": "…" }

// Discount: a 3% charge on the whole sale
{ "id": 4, "name": "Card payment fee", "appliesTo": null, "kind": "SOLID", "isCharge": true,
  "valueType": "PERCENT", "value": 3, "buyCount": null, "getCount": null, "tiers": [], "currency": "CAD", "…": "…" }
```

| `DiscountInput` field | Rules |
| --- | --- |
| `name` | Required; ≤ 80 characters |
| `appliesTo` | Optional item tag (≤ 30 characters); blank or missing → every item |
| `kind` | Required: `PRESET` (buy N, get M), `PER_AMOUNT` (price breaks) or `SOLID` (an amount or percentage) |
| `isCharge` | Optional; `true` adds the amount instead of taking it off |
| `valueType`, `value` | Required for `PRESET` and `SOLID`: `AMOUNT` (in `currency`, up to 2 decimals) or `PERCENT` (at most 100) |
| `buyCount`, `getCount` | Required for `PRESET`; 1–1000 each |
| `tiers` | Required for `PER_AMOUNT`: 1–20 `{ count, priceCents }`, each `count` different |
| `currency` | Optional; defaults to the account's. Amounts are converted to the sale's currency when applied |

- **How each kind works** on the eligible items (paid `ITEM` units with the `appliesTo` tag), dearest first: `SOLID` takes its amount or percentage off their total. `PRESET` goes through them in groups of `buyCount + getCount` and takes `value` off each of the `getCount` cheapest in a full group (`PERCENT` 100 makes them free). `PER_AMOUNT` repeatedly prices the largest bundle that fits at its tier price.
- Renaming an item tag (§3) also renames it in `appliesTo`. Deleting a tag doesn't: its discounts keep the tag and apply again once an item has it.
- Errors: `400 Enter how many to buy and how many to get`, `400 Choose amount or percentage and enter a value`, `400 A percentage can't be more than 100`, `400 Value can have at most 2 decimal places`, `400 Add at least one price break`, `400 Each price break needs a different count`.

## 5. Expenses: `/api/expenses`

*Source: `claude-demo`; sorting and `month-breakdown` from `merge-ui-mods`; description and expense tags from `implement-user-login` (Oct 22).*

Same endpoints as Sales, with `GET /api/expenses/month-breakdown?from&to&tag` in place of `month-summary`.
`GET /api/expenses/line-report` returns all classified expense lines with their original transaction IDs,
source and display currencies, and line totals for the grouped expense views.

- **List:** `search` matches tags, the description, or line names (item names and plain-cost descriptions). `sort` is `incurredAt` (default), `id`, `total` or `tags` (first tag, ignoring case); `order` is `desc` (default) or `asc`. Untagged expenses go last either way.
- **Filters:** optional `category`, `subcategory`, `manufacturer`, `type`, `from` and `to` filters can be combined. Classification filters match an expense when at least one of its lines matches; `from` and `to` are inclusive UTC calendar dates. `type` is `product`, `shipping`, `fee` or `other`.

```json
// Expense
{
  "id": 5,
  "incurredAt": "2026-10-10T12:00:00.000Z",
  "description": "Flower Print x 200, Shipping x 1",
  "tags": ["supplies"],
  "currency": "CAD", "originalAmount": 175.00, "originalCurrency": "CAD",
  "totalCents": 17500,
  "items": [
    { "id": 11, "itemId": 7, "itemName": "Flower Print", "quantity": 200, "unitCostCents": 75, "totalCents": 15000, "category": "Materials", "subcategory": "Prints", "manufacturer": "Studio", "type": "product" },
    { "id": 12, "itemId": null, "itemName": "Shipping", "quantity": 1, "unitCostCents": 2500, "totalCents": 2500, "category": "Delivery", "subcategory": "", "manufacturer": "", "type": "shipping" }
  ],
  "createdAt": "2026-10-10T12:01:00.000Z",
  "updatedAt": "2026-10-10T12:01:00.000Z"
}

// ExpenseInput
{
  "incurredAt": "2026-10-10T08:00:00-04:00",
  "currency": "CAD",
  "description": "",
  "tags": ["supplies"],
  "items": [
    { "itemId": 7, "quantity": 200, "unitCostCents": 75, "category": "Materials", "subcategory": "Prints", "manufacturer": "Studio", "type": "product" },
    { "itemId": null, "description": "Shipping", "quantity": 1, "unitCostCents": 2500, "category": "Delivery", "subcategory": "", "manufacturer": "", "type": "shipping" }
  ]
}

// ExpenseMonthBreakdown: restock spending vs running costs this month (or the chosen period)
{
  "periodStart": "2026-10-01T00:00:00.000Z", "periodEnd": "2026-11-01T00:00:00.000Z",
  "previousPeriodStart": "2026-09-01T00:00:00.000Z",
  "restockCents": 15000, "runningCents": 2500, "totalCents": 17500,
  "previousTotalCents": 21000,
  "largestExpense": { "id": 5, "incurredAt": "2026-10-10T12:00:00.000Z", "description": "Flower Print x 200, Shipping x 1", "totalCents": 17500 },
  "topRestockItems": [{ "id": 7, "name": "Flower Print", "units": 200, "spentCents": 15000 }]
}
```

| `ExpenseInput` field | Rules |
| --- | --- |
| `incurredAt` | Required; ISO-8601 timestamp with an offset, no more than a year from today (UTC), as a sale's `soldAt` |
| `currency` | Optional on older clients; one of CAD, USD, EUR, GBP or AUD; defaults to the account currency |
| `description` | Optional; ≤ 200 characters, trimmed; default `""`. Blank → the server writes it from the lines: `"Flower Print x 200, Shipping x 1"` (cut to 200 characters with `…`) |
| `tags` | As for items; default `[]`. The form offers the business's expense tags (§5.1), but any tag is accepted |
| `items` | 1–50 lines |
| line `itemId` | One of your items (**restocks** it), or `null`/omitted for a plain cost |
| line `description` | Required when `itemId` is `null` (`Pick an item or enter a description`, on `items.N.description`); ≤ 120 characters, trimmed. Ignored when `itemId` is set |
| line `quantity` | ≥ 1 |
| line `unitCostCents` | 0–999,999,999 cents ($0.00–$9,999,999.99) |
| line `category` / `subcategory` | Optional; up to 60 characters each |
| line `manufacturer` | Optional; up to 100 characters |
| line `type` | Optional; `product`, `shipping`, `fee` or `other`; defaults to `product` for restocks and `other` for free-text costs |

**Behavior:**
- A restock line increases the item's stock and copies the item's current name into `itemName`; a plain-cost line's `itemName` is its `description`. Unlike sales, the cost is whatever the client sends, not the item's price.
- An `itemId` that isn't one of yours → `400 Item 7 does not exist`, and nothing is saved.
- `totalCents` (line and expense) is calculated by the server.
- Editing or deleting an expense undoes its restocks first. Only the net change has to be in stock: an edit that lowers a restock of 10 to 8 needs 2 unsold units, so the restock can still be edited after some of it sold. If the edit or delete would leave less than zero in stock → `400 Can't undo the restock of "Flower Print": only 3 in stock, need to remove 10 (some may have already been sold)`, and nothing changes. Lines whose item was deleted are skipped.
- `bulk-delete` skips ids that don't exist or aren't yours; `deleted` counts only the expenses actually deleted. If any one of them can't be undone, none are deleted.
- `month-breakdown`: this UTC month, or with `from` and `to` the period Expense Analytics' date filter chose (the same rules and 400s as `month-summary`, §4). It counts costs from every page (see §6, "Expenses" in Analytics). `restockCents` sums lines with an item, `runningCents` everything else (a restock whose item was deleted counts as running). `topRestockItems` lists up to 5 items, most spent first, ties by name. `previousTotalCents` is the spending in `[previousPeriodStart, periodStart)`: the whole of last month for this month (this month's is only so far), otherwise the same number of days just before the chosen period (Sep 1–Nov 30 compares with Jun 2–Aug 31). `largestExpense` is the period's costliest expense from any page (a market's table fee and extra expenses are two; `id` is the record's id on its own page), each converted to the account's currency first (the later one, then the higher id, on a tie); `null` with no expenses. `tag`, repeatable, counts only costs whose first tag is one of those (`"Untagged"` for none), in the period and the one compared, as Expense Analytics' tag filter chose (the same rules as `expense-trends`, §6).

### 5.1 Expense tags: `/api/expense-tags`

*Source: `implement-user-login` (Oct 22).* The choices in the expense form's Tag dropdown. Each business has its own list and can add to it. An expense still stores its tags as strings in `tags`, so search and Analytics don't depend on this list.

| Method | Path | Request body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET` | `/api/expense-tags` | — | `200` `ExpenseTag[]`, oldest first (not paginated) | — |
| `POST` | `/api/expense-tags` | `{ "name": "shipping" }` | `201` `ExpenseTag` | `400` invalid name; `409 Tag "shipping" already exists` |
| `PUT` | `/api/expense-tags/{id}` | `{ "name": "shipping" }` (rename; also renames the tag on this business's existing expenses) | `200` `ExpenseTag` | `400`; `404`; `409` the name is taken |
| `DELETE` | `/api/expense-tags/{id}` | — | `204`; only removes it from the list, expenses keep their tag text | `404` |

```json
// ExpenseTag
{ "id": 6, "name": "shipping" }
```

- `name`: required; 1–30 characters (the same limit as any tag), trimmed. Names are unique per business, **ignoring case** (`Rent` conflicts with `rent`).
- New businesses start with `supplier`, `supplies`, `rent`, `utilities` and `market`.
- Expense tags can't be renamed or deleted yet.

## 6. Analytics: `/api/analytics` (US3)

*Source: `claude-demo`; `inventory` from `merge-ui-mods`.*

### `GET /api/analytics/summary?range` or `?from&to`, plus optional `&channelId`

One response drives the whole dashboard, for either a fixed `range` or a chosen period.

**A chosen period** (the Analytics page's date filter): `from` and `to` are ISO dates (`2026-10-01`), both included. Give both or neither. When given, they take precedence over `range`, `range` in the response is `"custom"`, and the totals count only that period. The bucket size follows the period's length:

| Period length | Buckets |
| --- | --- |
| Up to 31 days | One per day, labelled `Oct 5` |
| Up to 183 days | One per week, from Monday; `buckets` holds each week's Monday. The label is the week's first day in the period, so a partial first week is labelled with `from` |
| Longer | One per month, labelled `Oct`, or `Oct 2025` when the period spans more than one year |

Errors (`400`): only one of `from`/`to` given, `from` after `to`, a period of 100 years or more, or a date that isn't `YYYY-MM-DD`.

**A fixed range** (used by Home), when there's no `from`/`to`:

| `range` | Period | Buckets |
| --- | --- | --- |
| `week` | The last 7 days | One per day, labelled `Mon`, `Tue`, … |
| `month` | Month to date | One per day so far, labelled `1`, `2`, … |
| `ytd` | Year to date | One per month, labelled `Jan`, `Feb`, … |
| `12months` (default) | The last 12 calendar months | One per month |

Each fixed range ends with today, so records dated later (such as an upcoming market's fees) don't count yet.

Revenue and expenses are grouped by each record's **first tag** (records without tags count as `"Untagged"`): the top 3 tags by value, with the rest combined as `"Other"`. Days and months are UTC.

**A channel** (optional, with either of the above; the Analytics page no longer offers it): `channelId` counts only that channel's sales, in `totalRevenueCents`, `revenueSeries`, `salesByTag` and `revenueByChannel`. Expenses aren't recorded per channel, so `totalExpensesCents`, `expenseSeries` and `expensesByTag` still cover every expense, and `netProfitCents` is then that channel's revenue minus all expenses. Another business's channel matches no sales. `400` validation error for a `channelId` below 1.

```json
{
  "range": "12months",
  "granularity": "month",
  "buckets": ["2025-11", "2025-12", "2026-01"],
  "bucketLabels": ["Nov", "Dec", "Jan"],
  "totalRevenueCents": 95000,
  "totalExpensesCents": 12500,
  "netProfitCents": 82500,
  "revenueSeries": [
    { "label": "print", "values": [12000, 8000, 15000] },
    { "label": "Other", "values": [3000, 0, 2500] }
  ],
  "expenseSeries": [
    { "label": "supplies", "values": [5000, 0, 7500] }
  ],
  "salesByTag": [
    { "label": "print", "valueCents": 35000 },
    { "label": "Other", "valueCents": 5500 }
  ],
  "revenueByChannel": [
    { "label": "Online", "valueCents": 30000 },
    { "label": "In person", "valueCents": 10500 }
  ],
  "expensesByTag": [
    { "label": "supplies", "valueCents": 12500 }
  ]
}
```

- `granularity` is `"day"`, `"week"` (chosen periods only) or `"month"`.
- `buckets` are `YYYY-MM` (monthly) or `YYYY-MM-DD` (daily, or a week's Monday), oldest first. Each series' `values` line up with `buckets`.
- The totals cover the selected range (up to today) or period, not all time. `netProfitCents` = `totalRevenueCents − totalExpensesCents`.
- **Expenses** in Analytics (here, `date-range`, `expense-trends`, `expense-tags`, and `/api/expenses/month-breakdown`) means every cost the business recorded, on any page: Expenses records, Online Shop, commission and miscellaneous expenses, and each market's table fee and extra expenses (not for a market with status `REJECTED` or going `NO`, since those aren't paid). A cost kept as a day (all but Expenses records) counts from that day's midnight UTC; a market's two costs fall on its start date. Each keeps its own tags, so a market's costs are grouped under the market's first tag.
- A series appears only if it has at least one record in the range.
- `revenueByChannel` has one entry per channel (by name) with revenue in the range or period, largest first, then by name. Channels aren't folded into `"Other"`, since a business has only a few.
- `expensesByTag` does the same for expenses, by each expense's first tag (`"Untagged"` if none): every tag, largest first, then by name, not folded into `"Other"` like `expenseSeries`.

### `GET /api/analytics/date-range`

The first and last day (UTC) with a sale or expense, which are the two ends of the date filter's slider. Both are `null` when the business has no sales or expenses. `today` is the server's UTC date.

```json
{ "firstDate": "2025-08-01", "lastDate": "2026-10-29", "today": "2026-11-01" }
```

### `GET /api/analytics/inventory`

Current stock grouped by first tag. It's a snapshot, so `range` doesn't apply. Tags past the top 7 are combined as `"Other"`, listed last.

```json
{
  "byTag": [{ "label": "print", "quantity": 180, "itemCount": 6 }, { "label": "Other", "quantity": 20, "itemCount": 3 }],
  "totalQuantity": 310,
  "totalItems": 22
}
```

### The deeper Analytics pages

Each feeds one page's charts. Money is in the account's currency (sales and expenses keep the currency they were recorded in, so each subtotal is converted before it's added); days and months are UTC.

**`GET /api/analytics/sales-trends`, optional `?from&to` and `?channelId` (repeatable)** (Sales Analytics): the period `from` to `to` (ISO dates, both included), bucketed by day, week or month exactly as the summary's chosen periods (`granularity`, `buckets`, `bucketLabels` as there). With neither, the last 12 calendar months up to today, by month. The same `400`s as the summary: only one of `from`/`to`, a backwards period, or one of 100 years or more. `channelId` counts only that channel's sales, in every field; repeat it (`?channelId=1&channelId=3`) for several channels' sales together. Another business's channel matches no sales. `revenueCents` and `saleCounts` line up with `buckets`; `channelSeries` is revenue over time by channel: the top 3 channels by revenue, then `"Other"` for the rest, each lined up with `buckets` (with `channelId`s, just those channels). `byWeekday` runs Monday to Sunday; `byChannel` lists every channel with revenue, largest first.

```json
{
  "granularity": "month",
  "buckets": ["2026-09", "2026-10", "2026-11"], "bucketLabels": ["Sep", "Oct", "Nov"],
  "revenueCents": [120000, 95000, 30000], "saleCounts": [40, 31, 9],
  "channelSeries": [{ "label": "Online", "values": [70000, 60000, 20000] }, { "label": "In person", "values": [50000, 35000, 10000] }],
  "byWeekday": [{ "day": "Mon", "saleCount": 8, "revenueCents": 24000 }],
  "byChannel": [{ "label": "Online", "valueCents": 150000 }]
}
```

**`GET /api/analytics/expense-tags`** (Expense Analytics' tag filter): every first tag on the business's expenses at any time, as a JSON array of names, by name ignoring case, with `"Untagged"` last if some expenses have no tag. Unlike `GET /api/expense-tags` (the expense form's list), it includes tags since removed from that list, which old expenses keep. `[]` with no expenses.

**`GET /api/analytics/expense-trends`, optional `?from&to` and `?tag` (repeatable)** (Expense Analytics): the same period and buckets, `from`/`to` as above. `tag` counts only expenses whose first tag is that one (`"Untagged"` for those with none) in every expense field; repeat it (`?tag=rent&tag=stock`) for several tags' expenses together. Each value is one tag, even with a comma in it. Blank values are ignored, and tags no expense has give zeros. Restocks are expense lines linked to an item, running costs the rest; revenue is there for profit, and always covers every sale, since sales have no expense tags. `expenseSeries` is spending over time by first tag, like the summary's: the top 3 tags by spending, then `"Other"` for the rest, each lined up with `buckets`. `byTag` is spending by first tag over the whole period, largest first, with tags past the top 6 combined as `"Other"`, listed last.

```json
{
  "granularity": "month",
  "buckets": ["2026-10", "2026-11"], "bucketLabels": ["Oct", "Nov"],
  "revenueCents": [95000, 30000], "restockCents": [20000, 7950], "runningCents": [25000, 13775],
  "expenseSeries": [{ "label": "rent", "values": [25000, 0] }, { "label": "Other", "values": [20000, 21725] }],
  "byTag": [{ "label": "rent", "valueCents": 50000 }, { "label": "Other", "valueCents": 4500 }]
}
```

**`GET /api/analytics/stock-health`** (Inventory Analytics): a snapshot. Item counts out of stock, low (1 to the low-stock threshold) and well stocked; stock value at selling price by first tag (top 7, then `"Other"`); and the 8 items that will run out first at their pace over the last `paceDays` days (today included), with `daysLeft` to one decimal (0 when out of stock).

```json
{
  "lowStockThreshold": 5, "outOfStockCount": 1, "lowStockCount": 2, "wellStockedCount": 19,
  "valueByTag": [{ "label": "print", "valueCents": 40000, "quantity": 50, "itemCount": 2 }],
  "paceDays": 30,
  "runningOut": [{ "id": 4, "name": "Mug", "quantity": 0, "unitsSold": 6, "daysLeft": 0.0 }]
}
```

## 7. Health: `/api/health`

No login required. `200 { "status": "ok", "database": "ok" }` when the database responds; `503 { "status": "error", "database": "unreachable" }` when it doesn't.

`GET /api/health/live`: no login required. Always `200 { "status": "ok" }` while the app is running; it never queries the database. Render uses it as its health check, so its frequent checks don't keep the database awake.

## 8. Not implemented yet

What the D2 user stories ask for that no branch implements:

| Story | Missing | Suggested addition |
| --- | --- | --- |
| **US3:** "charts showcasing the **number of sales** over time, and number of sales **per item**" | Sale counts over time are in `sales-trends` (Sales Analytics). There's still no per-item breakdown: `bestSellers` only covers the current month's top 3. | A per-item breakdown for the chosen period |
| — | Days and months use UTC, so evening sales in Toronto count toward the next day | Optional: bucket by `America/Toronto` |

## 9. Merge note

`merge-ui-mods` was written before login existed, so its new endpoints (`/items/insights`, `/items/low-stock`, `/sales/month-summary`, `/expenses/month-breakdown`, `/analytics/inventory`) don't filter by business. **Whoever merges second must add `business_id` scoping to those queries**, or they will return every business's data.

**Resolved (Oct 22):** `implement-user-login` merged `merge-ui-mods` and scopes all of these by business.
