# Jack-Of-All-Trades

## Description About The Project

Jack-Of-All-Trades is a business management app for small businesses, entrepreneurs and independent creators, such as an artist who sells prints at markets, online and on commission. Starting a small business means keeping track of sales, stock and costs, usually across spreadsheets and notes. The app keeps them in one place: record sales wherever they happen, keep inventory up to date automatically, track expenses, and see on the dashboards how the business is doing.

Jack-Of-All-Trades is a self-proposed CSC301 project (Team 18) with no external partner.

## Demo Video

Video: https://www.youtube.com/watch?v=_4AGjNHHEQ0

Permission: Teaching team only

## Try It Now

**Live app: https://jack-of-all-trades-app.onrender.com** (no install needed; works on phones too)

Dev site, which updates on every merge to `main`: https://jack-of-all-trades-dev.onrender.com (its own database; see [Environments and releases](#environments-and-releases)).

Log in with the demo account, a sample floral and stationery shop with products, sales, expenses, markets, commissions and discounts:

```
email:    demo@jackofalltrades.test
password: ChangeMe123!
```

...or click **Register** to create your own business. Every page only ever shows your own business's data.

## Contents

- **Using the app:** [Core Workflows](#core-workflows-what-to-try), [CSV Import and Export](#csv-import-and-export), [Screenshots](#screenshots), [Non-Functional Requirements](#non-functional-requirements)
- **Developing it:** [Prerequisites](#prerequisites), [Setup](#setup), [Running tests](#running-tests), [Project structure](#project-structure), [Adding a feature](#adding-a-feature), [API](#api), [Configuration](#configuration), [Troubleshooting](#troubleshooting)
- **Running and handing it over:** [Deploying to Render](#deploying-to-render), [Environments and releases](#environments-and-releases), [Handoff and Maintenance](#handoff-and-maintenance), [Next steps](#next-steps)
- **Background:** [Pull requests and code style](#deployment-and-github-workflow), [Project History](#project-history), [License](#licenses)

## Core Workflows (What to Try)

Log in as the demo account, then:

1. **Home:** use **Show** (under the greeting) to switch the tiles between the last 7 days, this month, this year and the last 12 months. A new account shows "No sales yet this month" instead of bare zeros. Below them, four cards preview each area, each with its period at the top right: the latest sales, the best and worst sellers of the last 30 days, the latest expenses, and the last two weeks of revenue. Click a card to open that page.
2. **Sales:** click **Add** to record a sale: pick a date, a channel and one or more items. Totals come from each item's price, and stock goes down automatically. Click **Filters** to narrow the table by channel and dates, for example to last December's Online sales; the row under the table totals the sales on the page. Under **Sales** in the sidebar, each kind of sale has its own page. Each list has a search box, and each market, month, commission or group shows its own totals:
   - **In-Person Markets:** add a market with its dates, location, table fee and status, open it, and record its sales and tips. The page shows its revenue, expenses and profit.
   - **Online Shop:** record an online sale or a shop expense, and its month gets a page with that month's sales, expenses and totals. Pick the currency to show them in at the top.
   - **Commissions:** add a request with who it's for, when it came in and its deadline, then record its sales, tips and expenses on its page.
   - **Miscellaneous:** add a group for anything else. Its sales can include one-time items that aren't in Inventory.
3. **Inventory:** add or edit products, with a photo, size, currency, tags and a note, and search by name or tag. Click **Upload photo** in the form; the photo is shrunk before it uploads, and a small copy shows next to the product's name. Turn **Active** off for a product you no longer sell: it stays in past sales but can't be sold. Click **Filters**, then **Tags**, and tick one or more tags to show only the items that have any of them.
4. **Expenses:** click **Add** to record a cost. Each line either restocks a product (its stock goes up) or is a free-text cost such as rent, and can have a category, sub-category, manufacturer and type. Under **Filters**, narrow the list by category, sub-category, manufacturer, type or dates, and use **View** to group the lines by category or by manufacturer.
5. **Discounts & Charges:** add a discount or charge once, for every item or for one tag: a solid amount or percentage, buy N get M, or price breaks. Then pick it when recording a sale.
6. **Analytics:** pick any period with the date fields or the slider. Every card covers that period and names it at its top right. The page shows Net Profit, revenue and expenses, one chart with both over time, and **Revenue by Channel** and **Expenses by Tag** beside it. Open **Sales**, **Expenses** or **Inventory** (the links at the top, or under Analytics in the sidebar) for more:
   - **Sales:** the period's sales, average and largest sale, and best sellers, then charts of revenue per channel, number of sales, average sale, busiest days and revenue by channel. Tick channels under **Channels** to narrow the cards and charts to them.
   - **Expenses:** **Spent** (against the same number of days before), **Largest expense**, where the money goes and the top restock spending, then charts of spending per tag, costs and profit, and restocks against running costs. Tick tags under **Tags** to narrow the cards and charts.
   - **Inventory:** stock value, **Low stock**, **Not selling** (in stock, but no sales this month) and **Tied up in unsold stock**, then charts of stock levels, stock value by tag, and days of stock left at the last 30 days' pace.

   Every chart has a **Show as a table** view.
7. **Settings:** change the account **currency** (preview first, then convert prices or only relabel them); rename channels and expense tags, choose which channel is the **Online Shop channel**, and set the low-stock cutoff (Preferences); choose which alerts appear in the bell (Notifications), which updates as soon as you save, e.g. a sale that brings an item down to low stock; and switch the theme or text size (Appearance).
8. **Public profile:** in Settings > Profile, set a link name (e.g. `demo-shop`) and click **Turn on**, then tick **Show on my public profile** on products (or tick several in Inventory and click **Show on profile**). Customers open `/p/demo-shop` with no account and see each public product with its photo. Under **Contact** you can also add a **Public email** and choose to show your phone; customers never see your login email, street address or stock counts, only "In stock" or "Sold out".
9. **Read aloud:** the bar at the bottom of every page reads it out, one highlighted passage at a time; **Previous section** and **Next section** skip around while it plays.

Home and Analytics count every cost, wherever it was recorded: Expenses records, Online Shop,
commission and miscellaneous expenses, and each market's table fee and extra expenses (a
market's costs count from its start date). The Expenses page lists only its own records; the
other costs are on their sales pages.

Tick rows in any table to act on several at once: **Delete**, and in Inventory also **Show on
profile** or **Hide from profile**. Online Shop sales are the ones in the Online Shop channel
(the one named `Online` at first), which you can change in Settings even after renaming it.

### CSV Import and Export

On Inventory, Sales and Expenses, click **Import / Export** (the **⋯** button on a narrow screen), then **Export CSV** or **Import CSV** to move business records in or out. Imports with an `id` update that record; rows with an empty `id`, or an `id` that no longer exists (for example after deleting it), create a new record with a new ID. IDs only refer to records in the current business. Import continues after row errors and reports which rows failed. Analytics has an export-only control for the selected date range and channel, along with the current inventory-by-tag snapshot.

Review the confirmation before importing: changes cannot be undone. Inventory imports preserve current stock when updating an existing item; `quantity` sets starting stock only for newly created items. Within one import, repeated IDs and identical rows without IDs are skipped after the first successful row, and their row numbers are reported. Exported text that could be interpreted as a spreadsheet formula is prefixed with an apostrophe; importing removes that protective prefix. For a manually authored CSV, double an initial apostrophe before a formula-like value if the apostrophe itself is part of the text.

Sales CSV import does not preserve market, commission or miscellaneous links, tips, discounts,
free/trade lines or one-time items. It rejects exported rows and updates to existing sales with
these details; edit them on their sales page instead. Older CSV exports do not contain this
protection, so do not use them to recreate such sales.

The export contains the record fields, including IDs, timestamps, computed totals and currencies. Imports require these columns:

| Section | Required columns |
| --- | --- |
| Inventory | `name`, `quantity`, `unitPriceCents`, `tags`, `note`, `isPublic` |
| Sales | `soldAt`, `channelId`, `description`, `tags`, `items` |
| Expenses | `incurredAt`, `description`, `tags`, `items` |

`tags` and `items` are JSON arrays inside CSV cells. For example, inventory tags use `["paper","gift"]`; a sale's `items` uses objects with `itemId` and `quantity`; an expense's `items` uses objects with `itemId` (or `null` for a non-inventory cost), `description`, `quantity` and `unitCostCents`, plus optional `category`, `subcategory`, `manufacturer` and `type` (`product`, `shipping`, `fee` or `other`). New items and expenses are recorded in the account currency. Use integer cents for money fields such as `unitPriceCents` and `unitCostCents`. Sales must reference an existing channel and inventory item. The application recalculates totals and currency-converted values during import; exported computed fields and timestamps are informational and are not overwritten. If a sale line references a deleted inventory item, that row cannot be imported until corrected.

The sample files in `docs/sample-data` contain example channel and item IDs, not IDs that work for every account. Before importing sample sales or expenses, replace each `channelId` and non-null `itemId` with IDs from your own Sales and Inventory exports. You can also find channel IDs at `/api/channels` while logged in. Import the sample inventory first if you need items, then export Inventory to find their assigned IDs. Rows with `itemId: null` are non-inventory expenses and need no item ID.

### Screenshots

**Home:** the **Show** period choice, this month's revenue, expenses, profit and low stock, then the Sales, Inventory, Expenses and Analytics cards.

![Home dashboard with this month's tiles and the Sales, Inventory, Expenses and Analytics cards](docs/screenshots/home.jpg)

**Inventory:** search, **Filters** (where the **Tags** filter is), **Import / Export** and **Add** above the product table, which ends with a totals row.

![Inventory page with search, the Filters, Import / Export and Add buttons, and the product table with its totals row](docs/screenshots/inventory.jpg)

**Sales:** the same toolbar above the sales table (the channel and date filters are under **Filters**), and the page's total under the table.

![Sales page with search, the Filters, Import / Export and Add buttons, and the sales table with its totals row](docs/screenshots/sales.jpg)

**Analytics:** links to the Inventory, Sales and Expense pages, the period filter, Revenue by Channel, Expenses by Tag, and revenue and expenses over time.

![Analytics page with section links, date filter, revenue by channel, expenses by tag, and the overview chart](docs/screenshots/analytics.jpg)

## Non-Functional Requirements

### Accessibility

- **Lighthouse accessibility** (Lighthouse 12.8, desktop, Dec 7, 2026, on `main`, the code the dev site runs): **100** on Home, Inventory, Sales, In-Person Markets, Online Shop, Commissions, Miscellaneous, Expenses, Discounts & Charges, Inventory Analytics and Settings; **96** on Analytics, Sales Analytics, Expense Analytics and Login. The 96s come from the date slider's handles being smaller than 24px, and the Register link's contrast against the text around it.

  ![Lighthouse accessibility score of 100 for the Home page](docs/screenshots/lighthouse.png)
  ![Lighthouse accessibility score of 96 for the Login page](docs/screenshots/lighthouse-login.png)

- **Keyboard:** every workflow above works with Tab, Enter and Esc, except ticking the Analytics filters (see [Next steps](#next-steps)). Dialogs start on their first field, keep focus inside, and return it to the button that opened them ([#9](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/9), [#14](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/14)).
- **Forms:** every field has a label; an error is tied to its field and read out by screen readers, and login and registration errors say what to fix ([#20](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/20)).
- **Orientation:** each page has its own title, so screen readers announce where you are.
- **Reading:** a body font designed for low-vision readers ([#22](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/22)), a text-size setting and dark mode (Settings > Appearance), reduced motion when the system asks for it, and a read-aloud reader ([#17](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/17)).

### Security

- **Passwords** are hashed with BCrypt and must be at least 8 characters, not all spaces. Changing your email or password needs the current password and signs out your other devices.
- **Sessions** use an HttpOnly, SameSite=Lax cookie (Secure over HTTPS). Every `/api` endpoint except login, registration, the health check and public profiles requires a login.
- **Authorization:** the server takes the business only from the session, never from the request, and every query is scoped to it. Asking for another business's record returns 404, and every module, including markets, the Online Shop, commissions, miscellaneous groups and discounts, has a test for this.
- **Input validation:** every request body is validated, with a message per field (e.g. a price must be between 0.00 and 9,999,999.99, quantities reject `2.7` and `"5"`, sales and expenses can be dated at most a year ahead, and a market's website must be an http or https address).
- **SQL injection:** every query uses named parameters; sort columns come from a fixed list.
- **Errors never expose internals:** clients get a short JSON message, e.g. `{"error":{"message":"Log in to continue"}}`; an unexpected error returns `"Internal server error"`, with details only in the server log.
- **No secrets in the repo:** configuration comes from environment variables (templates in `backend/.env.example` and `frontend/client/.env.example`); the deploy hooks are GitHub secrets. Public profiles return only an allowlist of fields.

### Production Readiness

- **CI/CD:** every pull request runs lint, type checks, the backend and frontend test suites, a build, and end-to-end browser tests against the built app, each job with a time limit. A merge to `main` deploys to the **dev** environment and a published release deploys to **prod**, each only after every check passes ([Environments and releases](#environments-and-releases), [Actions](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/actions)).
- **Health and failures:** Render checks `/api/health/live`, which never queries the database so Neon can scale to zero while the app is idle; if the database is down, requests fail fast with "Database is unavailable, try again shortly" (503) instead of hanging; if exchange rates can't load, the app falls back to cached or bundled rates.
- **Repeatable deploys:** one Docker image serves the API and the web app, and Flyway applies database migrations on startup ([Deploying to Render](#deploying-to-render)).
- **Loading and errors in the app:** lists show "Loading…" or dim while new data loads, a failed request shows its message on the page instead of a blank screen, and form errors appear under the field they belong to.
- **Phones and small screens:** below 720px wide the sidebar becomes a menu that opens over the page, wide tables scroll sideways on their own, and toolbars stack the search on its own row.

## Development Requirements

### Prerequisites

 * macOS, Linux or Windows
 * Git
 * [Java 25](https://adoptium.net/) and the Maven wrapper (`backend/mvnw`, no separate Maven install needed). Check with `java -version`. On macOS, Homebrew doesn't make Java 25 the default, so after `brew install openjdk@25` run this in each new terminal (otherwise the build fails with "release version 25 not supported"):

   ```bash
   export JAVA_HOME="$(brew --prefix openjdk@25)/libexec/openjdk.jdk/Contents/Home"
   ```
 * [Node.js](https://nodejs.org/) 22.13 or newer (24 LTS works too; `nvm use` reads `.nvmrc`) and npm 10+, to build/run `frontend/client`
 * A PostgreSQL database, either hosted (Neon, AWS RDS, Supabase, ...) or local (`docker compose up -d` in `backend/`)

### Tech stack

| Layer    | Technology                                                                 |
| -------- | --------------------------------------------------------------------------- |
| Frontend | React 19, TypeScript, Vite, React Router                                  |
| Backend  | Java 25, Spring Boot 4, Spring Security, Spring Data JPA / `JdbcClient`, Flyway, BCrypt, Maven |
| Database | PostgreSQL (Neon in production)                                           |
| Hosting  | Render (two Docker web services: dev and prod), Neon Postgres (one branch each) |
| Tooling  | ESLint, Prettier, Vitest + React Testing Library (frontend); Playwright (end-to-end); JUnit 5 + Testcontainers (backend tests); springdoc (Swagger UI) |

### Setup

```bash
git clone <repo-url> jack-of-all-trades
cd jack-of-all-trades

# 1. Local Postgres for the backend (runs on :5433, no setup needed)
cd backend && docker compose up -d && cd ..

# 2. Backend — seeds the demo account with sample data, picks up the local Postgres above by default
cd backend && SPRING_PROFILES_ACTIVE=demo ./mvnw spring-boot:run
# in a second terminal:
cd frontend && npm install && npm run dev -w client   # web app on http://localhost:5173
```

No Docker? Point the backend at any hosted Postgres instead by setting `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` and `SPRING_DATASOURCE_PASSWORD` (copy `backend/.env.example`; see [Configuration](#configuration)) before `./mvnw spring-boot:run`. Flyway creates the schema automatically on first connect either way.

The app requires a login. Register your own business account on first run, or log in as the seeded demo account, which starts with sample products, about six weeks of sales, some expenses, and a few markets, Online Shop expenses, commissions, a miscellaneous group and discounts:

```
email:    demo@jackofalltrades.test
password: ChangeMe123!
```

Open http://localhost:5173. In development the Vite dev server forwards `/api/*` to the backend on `:4000`. In production, the backend itself serves the built React app and the API from one URL.

### Scripts

Frontend (run from `frontend/`, not the repo root — there is no root `package.json`):

| Command             | What it does                      |
| ------------------- | ---------------------------------- |
| `npm run dev`       | Runs the web app with hot reload   |
| `npm test`          | Runs the frontend tests (Vitest)   |
| `npm run typecheck` | Type-checks the client and e2e tests |
| `npm run e2e`       | Runs the end-to-end tests (Playwright) against a running app |
| `npm run lint`      | Runs ESLint                        |
| `npm run format`    | Formats everything with Prettier   |
| `npm run format:check` | Checks formatting without changing files (what CI runs) |
| `npm run build`     | Builds `client/dist`               |

Backend (run from `backend/`):

| Command                          | What it does                                          |
| --------------------------------- | ------------------------------------------------------ |
| `./mvnw spring-boot:run`          | Runs the API (add `SPRING_PROFILES_ACTIVE=demo` to seed the demo account) |
| `./mvnw test`                     | Runs the JUnit/Testcontainers test suite (needs Docker) |
| `./mvnw -DskipTests package`      | Builds the jar (used by `backend/Dockerfile`)           |
| `docker compose up -d`            | Starts local Postgres on `:5433` for development        |

### Running tests

The backend has a JUnit 5 test suite (332 tests) covering the API endpoints, input
validation, auth and sessions, the sales, expense, analytics and notification
calculations, discounts (including several on one sale), item photos, commissions, and the market, commission and
miscellaneous sales groups. Tests run against a real PostgreSQL that Testcontainers starts in Docker, so
there's no database to set up.

You'll need Java 25 and a running Docker (Docker Desktop, OrbStack or colima).

```bash
cd backend
./mvnw test
```

A passing run ends with `Failures: 0, Errors: 0` and `BUILD SUCCESS`. The first run downloads
Maven dependencies and the Postgres image, so it takes a few minutes; after that it's about a
minute.

The frontend has a Vitest suite with React Testing Library (220 tests), covering login and
registration, protected routes, the inventory (with photos), sale, expense and discount forms,
the toolbar's search, filters and selection actions, the market, Online Shop, commission and
miscellaneous pages, Home, Analytics and its charts, CSV parsing, and the date and money helpers. It runs in a simulated browser (jsdom) with the API mocked, so it needs neither
Docker nor the backend:

```bash
cd frontend
npm test
```

The end-to-end tests (`frontend/e2e`, Playwright; 13 tests) drive Chromium through the real app: register,
log out and back in, pages that need a login, adding an item and selling some (stock goes down,
and the sale shows on Home and in Analytics), adding an expense, and a sale that brings an item
to low stock showing in the bell without a reload, the Inventory tag filter, the channel
and tag menus on Sales and Expense Analytics, the Home and Analytics layouts as the
sidebar opens and closes, and the account menu and notification panel closing. Each test registers its own
new business, so tests never share data and can run against any database. To run them locally,
start the backend and the web app as in [Setup](#setup), then:

```bash
cd frontend
npx playwright install chromium   # once, downloads the browser
npm run e2e                       # against http://localhost:5173; set E2E_BASE_URL for another URL
```

All three suites run in GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml))
on every pull request into `main` and every push to `main`. The end-to-end job builds the app
the way the Docker image does and runs after the other two pass. Nothing deploys unless all
three pass: a merge to `main` deploys to dev, and a published release deploys to prod. See recent runs in the [Actions tab](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/actions).

### Project structure

```
frontend/
  client/                    React app
    src/api/                 fetch wrappers, one file per resource
    src/components/          shared UI: layout, sidebar, toolbar, popups, modal, pagination, icons
    src/hooks/                data-loading hooks (useItems, useSales, ...)
    src/pages/                one folder per page (inventory, sales, markets, online, commissions, ...)
    src/utils/                money, dates, CSV and other helpers
    src/styles.css            design tokens + styles from the Figma wireframe
  e2e/                       Playwright end-to-end tests
backend/                     Java/Spring Boot API
  src/main/java/ca/jackofalltrades/<feature>/   controller -> service -> repository, one package per feature:
                                                 auth, items, sales, expenses, analytics, channels,
                                                 expensetags, markets, onlineshop, commissions,
                                                 miscellaneous, discounts, notifications, currency,
                                                 publicprofile, common (errors, security, health, API docs)
  src/main/java/ca/jackofalltrades/seed/        the demo account's sample data (demo profile only)
  src/main/resources/db/migration/              Flyway SQL migrations
  src/test/java/                                 JUnit 5 + Testcontainers tests
  compose.yaml                                    local Postgres for development
  Dockerfile                                       builds the one image that serves the API and the web app
  render.yaml                                      Render deployment config
docs/
  api-contracts.md           the API contract the backend implements
  sample-data/               example CSV files for import
.github/workflows/ci.yml     CI: checks, tests, and deploys to dev and prod
```

Each feature follows the same layers: **controllers** handle HTTP only, **services** hold business rules, and **repositories** (plus `*Queries` classes for reports) read and write the database. The core features (items, sales, expenses, analytics, public profiles) keep all their SQL there. The sales-category features added after D4 (`MarketService`, `OnlineShopService`, `CommissionService`, `MiscellaneousService`, `DiscountService`) and a few small services (`ChannelService`, `ExpenseTagService`, `NotificationService`, `CurrencyChangeService`, `AccountSecurityService`) run their queries with `JdbcClient` directly. A new feature should copy an existing one, e.g. `backend/src/main/java/ca/jackofalltrades/items`, and should be added to `docs/api-contracts.md` and tagged for Swagger UI to keep the docs accurate.

### Adding a feature

A worked path for a new area, e.g. "suppliers". Copy the closest existing feature at each step; `expensetags` is a small, complete example.

1. **Database:** add `backend/src/main/resources/db/migration/V<yyyymmdd>_<n>__<what>.sql`. A table of business records gets a `business_id` column, so every query can be limited to one business.
2. **Backend package:** `backend/src/main/java/ca/jackofalltrades/<feature>/` with a controller (HTTP only, `@Tag` for Swagger UI), a service (rules; it gets the business from `CurrentBusiness`, never from the request), a repository or `*Queries` class (SQL with named parameters), and request/response records with validation annotations. Throw `BadRequestException` or `NotFoundException` from `common/api` so errors keep the shared shape.
3. **Backend tests:** a class in `backend/src/test/java/ca/jackofalltrades/<feature>/` that extends `PostgresTestBase`, including a test that another business gets a 404.
4. **API docs:** add the endpoints to `docs/api-contracts.md` and the main ones to the [API](#api) table.
5. **Frontend data:** the types in `frontend/client/src/types.ts`, fetch functions in `src/api/<feature>.ts` (built on `apiRequest`), and a hook in `src/hooks/` if more than one page loads it.
6. **Frontend page:** `src/pages/<feature>/<Feature>Page.tsx` using the shared `Toolbar`, `Modal` and `Pagination`; add its route in `src/App.tsx` (inside the `AppLayout` routes) and its sidebar link in `src/components/sidebarNavItems.ts`.
7. **Frontend tests:** a `*.test.tsx` next to the page (see `src/test/fixtures.ts` for sample records), and an end-to-end test in `frontend/e2e/tests/` for the main flow.
8. **Docs:** a step in [Core Workflows](#core-workflows-what-to-try), then a pull request as in [Deployment and GitHub Workflow](#deployment-and-github-workflow).

### API

See [`docs/api-contracts.md`](docs/api-contracts.md) for the authoritative, endpoint-by-endpoint spec, or the interactive docs below for every endpoint. The table below lists the main ones.

**Interactive docs:** every running backend serves Swagger UI at `/swagger-ui.html` (locally, http://localhost:4000/swagger-ui.html) and the generated OpenAPI 3.1 spec at `/v3/api-docs`. Both are generated from the controllers by [springdoc](https://springdoc.org), so they always match the deployed code. Endpoints are grouped by feature, and a lock icon marks the ones that need a login. To try a locked endpoint, run `POST /api/auth/login` from the same page first: it sets the session cookie in your browser, and later calls send it automatically. Set `API_DOCS_ENABLED=false` to turn the docs off.

All error responses share one shape: `{ "error": { "message": string, "details"?: [{ "field", "message" }] } }`. Money is always sent as integer cents.

Every route except `/api/health`, `/api/health/live`, `/api/auth/*` and the read-only `/api/public/*` requires a logged-in session
(a cookie set by register/login) and returns 401 without one. Items, sales,
expenses, channels, expense tags, markets, the Online Shop, commissions,
miscellaneous groups, discounts and analytics are all scoped to the logged-in
business: one business can never see or modify another's data, even by
guessing an id in the URL.

| Method | Endpoint                 | Description                                |
| ------ | ------------------------ | ------------------------------------------ |
| GET    | `/api/health`            | Health check (also checks the database)    |
| GET    | `/api/health/live`       | Render's check; never queries the database |
| POST   | `/api/auth/register`     | Create a business account, logs you in     |
| POST   | `/api/auth/login`        | Log in (`{ email, password }`)             |
| POST   | `/api/auth/logout`       | Log out                                    |
| GET    | `/api/auth/me`           | The logged-in business, or 401             |
| GET    | `/api/items`             | List items (`page`, `pageSize`, `search`, repeatable `tag`) |
| GET    | `/api/items/tags`        | The tags in use, with how many items have each (`PUT`/`DELETE` with `?name=` rename or remove one) |
| GET    | `/api/items/:id`         | Get one item                               |
| POST   | `/api/items`             | Create item                                |
| PATCH  | `/api/items/:id`         | Update some fields of an item              |
| DELETE | `/api/items/:id`         | Delete item                                |
| POST   | `/api/items/bulk-delete` | Delete several items (`{ "ids": [1, 2] }`) |
| PUT    | `/api/items/:id/photo`   | Set an item's photo (`GET` reads it, `DELETE` removes it) |
| GET    | `/api/sales`             | List sales (`page`, `pageSize`, `search`)  |
| GET    | `/api/sales/:id`         | Get one sale                               |
| POST   | `/api/sales`             | Record a sale (decrements item stock)      |
| PATCH  | `/api/sales/:id`         | Replace a sale's date, tags and line items |
| DELETE | `/api/sales/:id`         | Delete a sale (restores item stock)        |
| POST   | `/api/sales/bulk-delete` | Delete several sales (`{ "ids": [1, 2] }`) |
| GET    | `/api/expenses`             | List expenses (`page`, `pageSize`, `search`)  |
| GET    | `/api/expenses/:id`         | Get one expense                               |
| POST   | `/api/expenses`             | Record an expense (restocks any linked items) |
| PATCH  | `/api/expenses/:id`         | Replace an expense's date, tags and lines     |
| DELETE | `/api/expenses/:id`         | Delete an expense (undoes any restock)        |
| POST   | `/api/expenses/bulk-delete` | Delete several expenses (`{ "ids": [1, 2] }`) |
| GET    | `/api/markets`              | In-person markets with their revenue, expenses and profit (also `/:id`, `POST`, `PATCH`, `DELETE`, `bulk-delete`) |
| GET    | `/api/online-shop/months`   | Online Shop sales and expenses by month; `/api/online-shop/expenses` holds the shop's expenses |
| GET    | `/api/commissions`          | Commissions with their totals; each one's expenses are under `/:id/expenses` |
| GET    | `/api/miscellaneous`        | Miscellaneous groups with their totals; each one's expenses are under `/:id/expenses` |
| GET    | `/api/discounts`            | Discounts and charges (`/applies-to` lists the tags one can target) |
| GET    | `/api/analytics/summary`    | Dashboard totals and charts (`range`, default `12months`, or `from`/`to`) |
| GET    | `/api/analytics/sales-trends`   | Sales Analytics charts (`from`, `to`, repeatable `channelId`) |
| GET    | `/api/analytics/expense-trends` | Expense Analytics charts (`from`, `to`, repeatable `tag`) |
| GET    | `/api/analytics/stock-health`   | Inventory Analytics charts                  |
| GET    | `/api/public/businesses/:slug`      | A business's public profile and public items (**no login needed**) |
| GET    | `/api/public/businesses/:slug/logo` | That business's logo (**no login needed**)                   |
| GET    | `/api/public/businesses/:slug/items/:itemId/photo` | A public item's photo (**no login needed**)  |

A sale is one transaction: a date, optional tags, and one or more line items
(`{ itemId, quantity }`). Each line's unit price is snapshotted from the item at
sale time, so editing an item's price later doesn't change past sales.

An expense is the same shape, but each line is `{ itemId?, description?, quantity, unitCostCents }`
and must give exactly one of `itemId` or `description`: an `itemId` line restocks
that item (adds `quantity` to its stock, using the unit cost you paid, not the
item's sale price); a `description` line (e.g. `"Rent"`) is a free-text cost with
no stock effect. Editing or deleting an expense undoes its restock first, and only
the net change has to be in stock: if the edit/delete would leave an item with
less than zero in stock (its restocked units were sold), it is rejected with a 400.

Analytics groups sales and expenses by each record's first tag (top 3 by value;
the rest fold into "Other"). Home's **Show** choice sends `range`: `week` (last 7
days), `month` (this month, by day), `ytd` (this year, by month) or `12months`
(the last 12 months, the default), each ending today. The Analytics pages send
the chosen dates as `from` and `to` instead, and every card and chart on the page
covers them.

### Configuration

Every variable is optional. Without any of them, `backend/src/main/resources/application.yml` defaults to the local Docker Postgres from `docker compose up -d`, so the [Setup](#setup) steps work as-is.

Templates with every variable and a comment for each are committed as `backend/.env.example` and `frontend/client/.env.example`. To use them, copy each to `.env` next to it, then uncomment and fill in only the variables you need (an unedited copy changes nothing). Both `.env` files are gitignored; **never commit real credentials**, and never put them in the `.env.example` files.

```bash
cp backend/.env.example backend/.env
cp frontend/client/.env.example frontend/client/.env
```

Spring Boot doesn't read `.env` on its own, so load it into your shell before starting the backend (or paste the values into your IDE's run configuration):

```bash
cd backend && set -a && source .env && set +a && ./mvnw spring-boot:run
```

Vite reads `frontend/client/.env` by itself when `npm run dev` or `npm run build` starts.

**Backend** (`backend/.env`; on Render, the service's **Environment** tab):

| Variable                      | Required | Description                                                                 |
| ------------------------------ | -------- | --------------------------------------------------------------------------- |
| `SPRING_DATASOURCE_URL`        | No       | `jdbc:postgresql://host/dbname?sslmode=require`. Default: `jdbc:postgresql://localhost:5433/jack` |
| `SPRING_DATASOURCE_USERNAME`   | No       | Default: `jack`                                                              |
| `SPRING_DATASOURCE_PASSWORD`   | No       | Default: `jack`                                                              |
| `SPRING_PROFILES_ACTIVE`       | No       | Set to `demo` to seed the demo account on startup                           |
| `PORT`                         | No       | Defaults to 4000 (Render sets it automatically)                             |
| `API_DOCS_ENABLED`             | No       | `false` turns off Swagger UI and `/v3/api-docs`. Default: `true`             |
| `EXCHANGE_RATES_SOURCE`        | No       | `live` (default) fetches exchange rates, falling back to cached or bundled ones; `fallback` uses only the bundled rates (as CI does). The other `EXCHANGE_*` settings are in [`backend/README.md`](backend/README.md) |

**Client** (`frontend/client/.env`, read at build time):

| Variable              | Required | Description                                                                              |
| --------------------- | -------- | ---------------------------------------------------------------------------------------- |
| `VITE_SUPPORT_EMAIL`  | No       | Support address shown on the Help page. Leave it empty to show a generic "ask the person who set up this app" line instead. Anything prefixed `VITE_` is visible in the browser, so never put secrets in client variables. |

### Troubleshooting

| Problem | Fix |
| --- | --- |
| The backend build fails with "release version 25 not supported" | Your shell is using an older Java. Set `JAVA_HOME` to Java 25 as in [Prerequisites](#prerequisites), then check `java -version`. |
| The backend stops with "Port 4000 was already in use" | Something else is on port 4000; stop it (`lsof -i :4000` shows what). Keep the backend on 4000, because the web app's dev server sends `/api` there. |
| `docker compose up` says port 5433 is already allocated | Another Postgres is on 5433. Stop it, or point the backend at it with the `SPRING_DATASOURCE_*` variables ([Configuration](#configuration)). |
| The app says "Database is unavailable, try again shortly" | Postgres isn't running or the `SPRING_DATASOURCE_*` values are wrong. Run `docker compose up -d` in `backend/`, or check the values. |
| The demo account doesn't exist | Start the backend with `SPRING_PROFILES_ACTIVE=demo`. It only fills the parts of the demo account that are empty (products, markets, discounts and so on), so it never overwrites your changes. |
| `./mvnw test` fails with "Could not find a valid Docker environment" | The backend tests start Postgres in Docker. Start Docker Desktop, OrbStack or colima and run them again. |
| `npm install` warns about the engine, or Vite won't start | Node is older than 22.13. Run `nvm use` in `frontend/` (it reads `.nvmrc`) or install Node 22 or 24. |
| `npm run e2e` says the browser executable doesn't exist | Run `npx playwright install chromium` once in `frontend/`. |
| The shell commands fail on Windows | They're written for bash. Use Git Bash or WSL, and `mvnw.cmd` instead of `./mvnw` in Command Prompt. |

### Deploying to Render

1. Create a Neon (or other hosted Postgres) database and copy its connection string.
2. In Render: since this repo isn't owned by the account deploying it, use **New > Web Service > Public Git Repository** (rather than **New > Blueprint**) and paste this repo's URL. (If you fork the repo into your own GitHub account, **New > Blueprint** on your fork reads `backend/render.yaml` and fills in steps 3–6 for you. You're still asked for the three `SPRING_DATASOURCE_*` values.)
3. Language: **Docker**. Dockerfile Path: `backend/Dockerfile`. Docker Build Context Directory: leave as `.` (the repo root — the Dockerfile needs both `backend/` and `frontend/client/`).
4. Health Check Path: `/api/health/live` (exactly — a trailing/duplicated path here will make every deploy time out waiting on the health check). Don't use `/api/health`: it queries the database, and Render's checks every few seconds would keep a Neon database awake around the clock and use up its monthly compute hours.
5. Environment variables: `SPRING_DATASOURCE_URL` (JDBC form, e.g. `jdbc:postgresql://<host>/<db>?sslmode=require`), `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, and `SPRING_PROFILES_ACTIVE=demo`.
6. The free instance type's 0.1 CPU is too slow to boot the JVM within Render's health-check window — every free-tier deploy we tried either failed outright or took 15+ minutes. Use the Starter instance type (0.5 CPU), which boots in under a minute.
7. Set **Auto-Deploy** to **Off**. Deploys are triggered from GitHub Actions, not by Render
   itself: "Public Git Repository" services don't get webhooks from a repo they don't own, and
   CI should only deploy commits that passed its checks. Copy the service's **Deploy Hook**
   (**Settings > Deploy Hook**) into a GitHub Actions secret: `RENDER_DEPLOY_HOOK_URL_DEV` for
   the dev service, `RENDER_DEPLOY_HOOK_URL` for prod. Never put a hook in the workflow file,
   because anyone with the URL can trigger a deploy. Manual redeploys still work via
   **Manual Deploy** on the service.

### Environments and releases

| Environment | URL | Database | Deploys when |
| --- | --- | --- | --- |
| **dev** | https://jack-of-all-trades-dev.onrender.com | Neon branch `dev` | Every merge to `main`, after all CI checks pass (`deploy-dev` job) |
| **prod** | https://jack-of-all-trades-app.onrender.com | Neon branch `production` | A GitHub release is published, after all CI checks pass on the tagged commit (`deploy-prod` job) |

Both are Render web services built from the same Dockerfile, set up as in the steps above, with
the same environment variables except the database host and password. CI sends the commit SHA with each
deploy hook (`&ref=<sha>`), so Render builds exactly the commit that passed the checks. The dev
database started as a copy of prod's data; Neon's **Reset from parent** on the `dev` branch
refreshes it.

**Releasing to prod:** try the change on the dev site first. Then on GitHub, open **Releases >
Draft a new release**, create a new tag on `main` (e.g. `D4` or `v1.1`), and click **Publish
release**. CI re-runs every check on that commit and then deploys it to prod. A pre-release
doesn't deploy; promoting it to a full release does.

**Rolling back prod:** on Render, open the prod service's **Events**, find the last good deploy and
click **Rollback**. It reuses that deploy's build, so it's quick. **Manual Deploy >
Deploy a specific commit** works too, but rebuilds. Publishing a release for an earlier commit
only deploys commits from after release deploys were added (PR #39), since a release runs the
workflow file from the tagged commit, and it waits for all of CI first.

## Handoff and Maintenance

### Who owns what

| Piece | What it holds | Owner today | How to take it over |
| --- | --- | --- | --- |
| GitHub repo `dakhmedova30/18-Jack-Of-All-Trades` | Code, CI, the two deploy-hook secrets | Team member `dakhmedova30` | The owner transfers it (**Settings > General > Transfer ownership**), or the partner forks it. Either way, check the two secrets under **Settings > Secrets and variables > Actions**. |
| Render: `jack-of-all-trades-app` (prod) and `jack-of-all-trades-dev` (dev) | The running app | Team member `h-santiago` | The owner invites the partner to the Render workspace, or the partner creates both services with [Deploying to Render](#deploying-to-render). |
| Neon project `jack-of-all-trades-java`, branches `production` and `dev` | All business data | Team member `h-santiago` | The owner invites the partner to the Neon organization, or the partner creates a new project and copies the data with `pg_dump` / `pg_restore`. |

Logins for these accounts are handed over separately through a secure, one-time link, never in this repo, an email or a chat. The demo account's login above is public on purpose; remove it before real customers use the app (step 6 below).

### Taking over in a new account

1. Get the code: the transferred repo or your fork.
2. Create a Neon project with a `production` branch and a `dev` branch, and copy each connection string.
3. Create the two Render services as in [Deploying to Render](#deploying-to-render), each with its own branch's database settings.
4. Copy each new service's **Deploy Hook** into the repo's Actions secrets: `RENDER_DEPLOY_HOOK_URL` for prod and `RENDER_DEPLOY_HOOK_URL_DEV` for dev. New services get new hooks, so the old secrets stop working. If a hook leaks, click **Regenerate hook** on Render and update the secret.
5. Merge any small change to `main` and check that the `deploy-dev` job passes and the dev site's `/api/health` returns `"database":"ok"`. Then publish a release to reach prod ([Releasing to prod](#environments-and-releases)).
6. For real customers, remove `SPRING_PROFILES_ACTIVE=demo` from the prod service and delete the demo account, whose password is public in this README.

### Routine maintenance

- **Is it up?** `GET /api/health` checks the app and the database; `GET /api/health/live` checks only the app. Render emails the workspace when a deploy or health check fails.
- **Database changes:** add a new Flyway file in `backend/src/main/resources/db/migration` named `V<yyyymmdd>_<n>__<what>.sql`. Never edit one that has already run; Flyway applies new files on the next deploy.
- **Rotating the database password:** reset it in Neon (**Roles**), then update `SPRING_DATASOURCE_PASSWORD` on the matching Render service (**Environment**) and redeploy it.
- **Keeping the database asleep when idle:** keep Render's health check on `/api/health/live`, never `/api/health` (see [Deploying to Render](#deploying-to-render)).
- **Refreshing dev data:** Neon's **Reset from parent** on the `dev` branch copies prod's data over it.

### Next steps

Everything the team built is merged into `main` and described above; the [Project History](#project-history) lists what each stage added. Known gaps, roughly in order of how much they matter to an owner:

- **Mixed currencies on one page:** the totals row under Sales and Expenses adds up the page's amounts and shows them in the account currency, even when some records are in another currency.
- **Editing an old sale recalculates its discounts:** a discount that still exists is worked out again from its current settings when its sale is edited, so changing a discount's amount and then editing an old sale changes that sale's total. A deleted discount keeps its saved amount. The fix is to keep each sale's discount amounts unless the owner picks the discount again.
- **Time zone:** the app decides which day a record falls on, and what "today" is, in UTC. Settings > Account saves a time zone, but nothing uses it yet, so near midnight Home's ranges can roll over a few hours early or late. The fix is to group dates by the business's time zone in the analytics and period queries.
- **Small fixes:** a product photo that fails to load shows the browser's broken-image icon instead of a placeholder; for Lighthouse 100 everywhere, make the date slider's handles at least 24px and underline the Register link; a few buttons' screen-reader names don't contain their visible text (e.g. **Import / Export** is read as "Import or export CSV"), which trips up voice control; and the Analytics filter menus open at the end of the page, so Tab from their button doesn't reach the checkboxes (a mouse or touch works).

## Deployment and GitHub Workflow

- **Pull requests:** every change goes through a pull request into `main` with a description of what changed and why. It needs an approval from a teammate who didn't write any of its code, and every CI check must pass before it's merged. Don't push to `main` directly.
- **Branches:** each change gets its own short-lived branch off `main`, named for what it does, e.g. `item-photos`, `align-analytics-data`, `profile-field-errors`. Delete it on GitHub after merging.
- **Deployment:** the app runs as two Render web services, dev and prod (see [Environments and releases](#environments-and-releases)). Every merge to `main` deploys to dev once CI's checks and tests pass; publishing a GitHub release deploys that commit to prod. Nothing is deployed that hasn't been reviewed and tested.

## Coding Standards and Guidelines

- **Style is automatic:** Prettier and ESLint check the frontend (`npm run format:check`, `npm run lint`), and CI fails if either finds a problem. The Java backend follows standard Maven and Spring Boot conventions.
- **Layers:** keep HTTP in controllers, rules in services and SQL in repositories or `*Queries` classes (see [Project structure](#project-structure)); new pages reuse the shared components such as `Toolbar` and `Modal`.
- **Names and errors:** use clear, descriptive names, validate every request body, and return the shared error shape (see [API](#api)) rather than exposing internals.
- **Tests and docs:** add tests with each change, and update `docs/api-contracts.md` and this README when behaviour changes.

## Project History

What each deliverable added, and how we answered the TAs' feedback. Pull request links show the full change and its review.

### After D4: the final version

Sales are now organized by where they happen. Under **Sales** in the sidebar, each kind has its own page with its own sales, expenses and profit ([#32](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/32)):

- **In-Person Markets:** each market's dates, location, table fee and application status, with its sales and tips.
- **Online Shop:** a page per month of online sales and shop expenses, shown in the currency you pick.
- **Commissions:** each request with who it's for, when it came in and its deadline, with its sales, tips and expenses.
- **Miscellaneous:** groups for everything else, whose sales can include one-time items that aren't in Inventory.
- **Discounts & Charges:** reusable discounts or charges (a solid amount or percentage, buy N get M, or price breaks) for every item or one tag, applied when recording a sale.

Products also have a size, their own currency, an amount sold and an **Active** switch, and expense lines have a category, sub-category, manufacturer and type, so Expenses can be grouped by category or manufacturer ([#32](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/32)). Products can have a photo, uploaded from the item form and shown in Inventory and on the public profile ([#49](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/49), [#53](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/53)). On the Analytics pages, every card now covers the chosen dates and names them ([#52](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/52)).

Every list page now shares one toolbar: search, a **Filters** panel with a count of active filters and **Reset**, an **Import / Export** menu, and delete or profile actions that appear only once rows are ticked. Tables show a totals row, the sidebar becomes an overlay menu on phones, and tables scroll sideways instead of the page ([#50](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/50)). Profile settings now show which field the server rejected, under that field ([#48](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/48)).

The demo account now also has sample markets, Online Shop expenses, commissions, a miscellaneous group and discounts ([#56](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/56)). The sales pages' API is described in `docs/api-contracts.md` and has its own Swagger UI groups ([#58](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/58)), with tests that each business sees only its own markets, commissions, groups and discounts, and that several discounts on one sale add up correctly ([#59](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/59)). Analytics' filter menus stay open while you tick several options, and the default dates end at today rather than at a record dated later, such as an upcoming market's fees ([#60](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/60)). Home and Analytics now count costs from every page: Online Shop, commission and miscellaneous expenses and market fees, not only Expenses records ([#57](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/57)). Fixes from a full-app bug hunt: a restock expense can be edited after some of it sold ([#61](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/61)); editing an old sale keeps a discount that was since deleted ([#62](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/62)); renaming an item tag keeps its discounts working, and the sale form flags a discount whose tag no item has ([#63](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/63)); nine smaller fixes, such as checking market dates and websites, limiting record dates to a year ahead, and Help topics for the newer pages ([#64](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/64)); the account menu closes again after you pick an option ([#65](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/65)); and the channel and tag filters on Sales and Expense Analytics narrow the cards as well as the charts ([#66](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/66)).

### D4

D4 makes the app ready to hand over. It now runs as two environments: every merge goes to a dev site and only a published release reaches prod. Every pull request is checked by end-to-end browser tests as well as the backend and frontend suites, and every running backend serves interactive API docs (Swagger UI). For owners:

- **Analytics** has a page each for Sales, Expenses and Inventory, with charts. Sales and Expenses can be narrowed to some channels or tags, and every chart has a "Show as a table" view for screen readers ([#36](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/36), [#45](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/45)).
- **Home** greets the business by name and shows four larger cards: the latest sales and expenses, the best and worst sellers of the last 30 days, and two weeks of revenue ([#46](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/46)).
- **CSV import and export** for Inventory, Sales and Expenses, and an export for Analytics ([#30](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/30)).
- **Inventory tag filter**: tick one or more tags to see the items that have any of them ([#41](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/41)).
- **Alerts show straight away**: the bell updates as soon as a save succeeds, instead of up to 2 minutes later ([#40](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/40)).
- **Public profile contact**: a public email and an optional phone number for customers ([#44](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/44)).
- **Read aloud** can skip to the previous or next section ([#37](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/37)).

Behind the scenes: dev and prod environments ([#39](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/39)), a prod URL that also works on the UofT network ([#42](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/42)), end-to-end tests ([#38](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/38)), Swagger UI ([#43](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/43)), and a database that sleeps while nobody uses the app ([#34](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/34)). Taking the project over is covered in [Handoff and Maintenance](#handoff-and-maintenance).

#### Response to D3 Feedback

| TA feedback at the D3 demo | What we changed | Where to see it |
| --- | --- | --- |
| Notifications should update faster | The bell refetches as soon as any save succeeds, and checks every 30 seconds while the tab is open ([#40](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/40)) | Sell an item down to its low-stock cutoff |
| Keep the public profile view-only | It stays view-only (no ordering); customers can now contact the business by email or phone ([#44](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/44)) | `/p/<link name>` |
| Make Analytics more detailed, with more realistic charts | A page each for Sales, Expenses and Inventory with trend charts, channel and tag filters, and new cards such as **Largest expense** and **Tied up in unsold stock** ([#36](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/36), [#45](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/45)) | Analytics in the sidebar |
| What would stop people using it? | Typing every record by hand: CSV import and export move existing records in and out ([#30](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/30)) | **Import CSV** above Inventory, Sales and Expenses |

<details>
<summary>Earlier deliverables: What's New in D3 and Response to D2 Feedback</summary>

#### What's New in D3

D3 turns the dashboards into answers: filter Sales by channel and dates, explore any period of your history on Analytics (date slider, channel filter, Revenue by Channel), and switch Home between the week, month or year. Owners can also set their account currency, see which products aren't selling, and manage their account, channels and alerts in Settings. The full analysis is in the [product evolution report](deliverables/D3/product-evolution.md).

##### Response to D2 Feedback

| TA feedback at the D2 demo | What we changed | Where to see it |
| --- | --- | --- |
| Make fonts and colours consistent | One heading font, one readable body font (Atkinson Hyperlegible) and shared colours ([#9](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/9), [#14](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/14), [#22](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/22)) | Every page |
| Make widgets consistent; show which items are low or not selling | One shared summary card, plus **Low stock** and **Not selling** panels ([#9](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/9), [#22](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/22)) | Analytics > Inventory |
| Put stock value and low stock, and this month and best sellers, at the top | Moved above the tables ([#9](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/9)); since then they have their own pages under Analytics, so Inventory and Sales open straight to their tables ([#36](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/36)) | Analytics > Inventory, Analytics > Sales |
| Change the cards' font | Card figures use the heading font ([#9](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/9), [#14](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/14)) | Home, Analytics |
| Add tests | 267 backend, 162 frontend and 9 end-to-end browser tests, run on every pull request ([#10](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/10), [#18](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/18), [#38](https://github.com/dakhmedova30/18-Jack-Of-All-Trades/pull/38)) | [Running tests](#running-tests) |

</details>

## Licenses

The project is released under the MIT License (also in [`LICENSE`](LICENSE)):

MIT License

Copyright (c) 2026 Jack-Of-All-Trades Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

<br>

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

<br>

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
