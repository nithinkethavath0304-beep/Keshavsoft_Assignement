# Orbit Retail Admin: a customized Mazer dashboard

This is a customized fork of **[Mazer](https://github.com/zuramai/mazer)** (Bootstrap 5 admin template, MIT). It turns the static demo into a small, data-driven **e-commerce operations dashboard** for a fictional store, *Orbit Retail*.

Every number, chart, table and list on the new pages comes from **`data.json`** or a **REST API with the same data**. You can switch between the two at runtime. No figures are hard-coded in the HTML.

| Dashboard | Orders | Products |
|---|---|---|
| ![Dashboard](docs/screenshots/dashboard.jpg) | ![Orders](docs/screenshots/orders.jpg) | ![Products](docs/screenshots/products.jpg) |

| Dark mode | Mobile (390px) |
|---|---|
| ![Dark](docs/screenshots/dashboard-dark.jpg) | ![Mobile](docs/screenshots/mobile.jpg) |

---

## 1. Setup

Requirements: **Node 18+** and **Yarn 1.x** (the repo ships a `yarn.lock`).

```bash
git clone <your-fork-url> orbit-admin
cd orbit-admin
yarn install            # or: npm install --legacy-peer-deps  (upstream has a vite peer-dep conflict)

yarn dev                # http://localhost:5173  (hot reload + mock API)
yarn build              # production build → dist/
yarn preview            # serve dist/ on http://localhost:4173 (+ mock API)
```

- **JSON mode** (the default) works anywhere, including a static host serving `dist/`.
- **API mode** needs the mock API, which runs inside `yarn dev` and `yarn preview`. It can also point at a real backend (see §4).

---

## 2. What changed

### Pages

| Page | File | Highlights |
|---|---|---|
| **Dashboard** | `src/index.html` | 4 KPI cards with month-over-month trend, revenue vs target (3/6/12-month toggle), sales by category donut, top products, recent orders, revenue by city, order-status breakdown |
| **Orders** *(new)* | `src/orders.html` | Debounced search, status filter, page size, sortable columns, pagination, order-detail modal. Filter state is kept in the URL (`?q=…&status=…&sort=…&page=…`) |
| **Products** *(new)* | `src/products.html` | Card grid with category chips generated from the data, search, 5 sort modes, stock status and level, units sold and revenue per product |

### Layout and UI

- **Theme**: a new brand palette lives in four variables at the top of `src/assets/scss/_variables.scss` (`$brand-primary`, `$brand-ink`, `$brand-body-bg`, `$brand-body-text`). Bootstrap's primary colour, headings, sidebar links, alerts and list-group states all use them, so changing those four values re-themes light **and** dark mode. Hard-coded `#435ebe` values were removed.
- **Top bar** (`src/partials/topbar.html`, new, included in `layouts/master.html`):
  - global order search that deep-links to Orders
  - notifications dropdown with an unread count and mark-as-read (saved in localStorage)
  - user menu bound to `data.user`
  - **data-source switch** (data.json ↔ REST API)
- **Sidebar**: Orbit logo and wordmark. The menu is now *Dashboard / Orders / Products*. The original Mazer component pages are kept under **Template › Mazer UI kit**.
- **Custom components**: `src/assets/scss/_orbit.scss` styles the KPI cards, trend pills, list rows, sortable table, toolbar, chips and product cards. It uses Bootstrap CSS variables, so the components work in **dark mode**. Charts re-theme live when the dark-mode switch flips.
- **Responsive**: built on Bootstrap 5 grid and utilities. KPI cards stack their icons on phones, less-important table columns hide at `md`/`lg`, and toolbars collapse to one column. Tested at 390px, 820px and 1440px.
- **States**: skeleton placeholders while loading, empty states, and error panels with **Retry**. If API mode is used without the mock server, the error message explains how to fix it.
- **Accessibility**: sortable headers set `aria-sort`, table rows open with the keyboard (Enter/Space), live regions announce result counts, and icon-only buttons have labels.

### Files added or modified

```
mock-api.js                              NEW  Vite plugin: REST endpoints over data.json
vite.config.js                           MOD  registers mockApi(), site title
src/static/data/data.json                NEW  sample dataset (served at /data/data.json)
src/assets/js/app/
  config.js                              NEW  data-source + API base resolution
  services/dataService.js                NEW  single data API used by all pages (JSON | REST)
  lib/query.js                           NEW  pure filter/sort/paginate/aggregate (shared browser + server)
  lib/format.js                          NEW  Intl currency/number/date formatting from data locale
  lib/dom.js                             NEW  auto-escaping html`` templates, skeleton/empty/error helpers
  lib/categories.js                      NEW  category icons/colours, status → Bootstrap colour
  components/charts.js                   NEW  ApexCharts wrapper synced with dark mode
  components/topbar.js                   NEW  user, notifications, data-source switch
  components/orderStatus.js              NEW  status badge
  pages/dashboard.js | orders.js | products.js   NEW  page controllers
src/index.html                           MOD  rebuilt dashboard markup
src/orders.html, src/products.html       NEW
src/partials/topbar.html                 NEW
src/partials/footer.html                 MOD
src/layouts/master.html, sidebar.html    MOD  top bar include, brand, module script
src/sidebar-items.json                   MOD  new menu
src/assets/scss/_variables.scss (+ dark) MOD  brand palette
src/assets/scss/_orbit.scss              NEW  custom component styles
src/assets/static/images/logo/orbit.svg  NEW
```

---

## 3. Data model (`src/static/data/data.json`)

```jsonc
{
  "meta":          { "store", "currency": "INR", "locale": "en-IN", "generatedAt", "reportingMonth": "2026-11" },
  "user":          { "name", "role", "email" },
  "notifications": [{ "id", "type": "warning|danger|success|info", "icon", "title", "text", "time", "read" }],
  "monthlySales":  [{ "month": "2026-11", "revenue", "orders", "newCustomers", "visitors", "target" }],   // 12 months
  "products":      [{ "id", "name", "category", "price", "stock", "rating" }],                             // 14
  "orders":        [{ "id", "date", "customer": { "name", "email", "city" },
                      "items": [{ "productId", "qty", "price" }], "total", "status", "payment" }]           // 172, Sep–Nov 2026
}
```

All names and emails are fictional (`@example.com`). Currency and locale formatting comes from `meta`, so changing `"currency": "USD", "locale": "en-US"` re-formats every amount and date.

**Derived, not stored:** the KPIs, category/city totals, top products, status counts, per-product units sold and revenue are **calculated** from the raw orders and monthly sales in `lib/query.js`. Cancelled orders are excluded from revenue figures.

---

## 4. Integration logic

```
 page controller (pages/*.js)
        │  await dataService.getOrders({ q, status, sort, dir, page, limit })
        ▼
 services/dataService.js ──► JSON mode: fetch data/data.json once (cached promise) → lib/query.js in the browser
                         └─► API mode : fetch {apiBase}/orders?… → mock-api.js → the same lib/query.js in Node
```

- **One contract, two sources.** Pages only call `dataService` methods (`getMeta`, `getDashboard`, `getOrders`, `getOrder`, `getProducts`). They never call `fetch` directly. Because `lib/query.js` is shared by the browser and the mock server, both modes return **identical response shapes**. The automated checks below confirm this.
- **Choosing the source** (`config.js`, first match wins):
  1. `?source=json` or `?source=api` in the URL (also remembered)
  2. the switch in the user menu (saved in `localStorage`)
  3. `window.ORBIT_CONFIG = { source, apiBase, jsonUrl }` set before the scripts load
  4. default `json`
- **A real backend** only needs to implement the endpoints below. Then set `window.ORBIT_CONFIG = { source: "api", apiBase: "https://api.example.com/v1" }`.
- **Robustness:**
  - requests time out after 8s
  - non-JSON and HTTP errors become a typed `DataError`
  - a failed JSON load can be retried
  - out-of-order responses (fast typing) are ignored by a request counter
  - all data is escaped before insertion by the `html` tagged template (XSS-safe)

### Mock API endpoints (`yarn dev` / `yarn preview`)

| Method | Endpoint | Query params | Returns |
|---|---|---|---|
| GET | `/api/meta` | | `{ meta, user, notifications }` |
| GET | `/api/dashboard` | | `{ kpis[], monthlySales[], salesByCategory[], topProducts[], salesByCity[], statusBreakdown[], recentOrders[], period }` |
| GET | `/api/orders` | `q`, `status`, `sort` (`id,date,customer,city,items,total,status`), `dir` (`asc,desc`), `page`, `limit` (1–100) | `{ data: Order[], meta: { total, page, limit, pages, sort, dir } }` |
| GET | `/api/orders/:id` | | Order with `items[].product` and `items[].lineTotal`, or 404 |
| GET | `/api/products` | `q`, `category`, `sort` (`popular,rating,price-asc,price-desc,stock`) | `{ data: Product[] (+unitsSold, revenue, stockStatus), meta: { total, categories } }` |

Every endpoint accepts `?delay=<ms>` to simulate a slow network (default 250ms). The mock reads `data.json` on each request, so edits show up on refresh.

```bash
curl "http://localhost:5173/api/orders?q=mumbai&status=Delivered&sort=total&dir=desc&limit=5"
```

---

## 5. Verification

The production build was checked in headless Chrome against `yarn preview`, in **both** data modes:

- search, status filter, sort asc/desc, pagination and the order modal
- category chips and the product count
- KPIs, the chart range toggle and the notification count
- the error state with Retry (simulated HTTP 500)
- no console errors on Dashboard, Orders or Products

Layout was reviewed at 390 / 820 / 1440px in light and dark themes.

## 6. Credits and licence

Based on [Mazer](https://github.com/zuramai/mazer) by Ahmad Saugi (MIT). The original README is kept as [`README.mazer.md`](README.mazer.md). The original component pages are still built and linked from the sidebar.
