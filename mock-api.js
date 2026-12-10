/**
 * Mock REST API for Orbit Retail, mounted into the Vite dev & preview servers.
 *
 * It reads src/static/data/data.json on every request (edit the file, refresh, see changes)
 * and answers with the SAME query functions the browser uses in JSON mode
 * (src/assets/js/app/lib/query.js), so both data sources behave identically.
 *
 * Endpoints (all GET, JSON):
 *   /api/meta                      store meta, current user, notifications
 *   /api/dashboard                 KPIs + chart/list aggregates for the dashboard
 *   /api/orders?q&status&sort&dir&page&limit
 *   /api/orders/:id                one order with product details on each line item
 *   /api/products?q&category&sort
 *
 * Add `delay=<ms>` to any request to simulate a slow network, e.g. /api/orders?delay=1500
 */
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import {
  buildDashboard,
  expandOrder,
  queryOrders,
  queryProducts,
} from "./src/assets/js/app/lib/query.js"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_FILE = path.resolve(__dirname, "src/static/data/data.json")
const DEFAULT_LATENCY_MS = 250

function loadDb() {
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"))
}

function send(res, status, body) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  res.end(JSON.stringify(body))
}

const routes = [
  { pattern: /^\/meta$/, handler: (db) => ({ meta: db.meta, user: db.user, notifications: db.notifications }) },
  { pattern: /^\/dashboard$/, handler: (db) => buildDashboard(db) },
  { pattern: /^\/orders$/, handler: (db, _m, q) => queryOrders(db.orders, q) },
  {
    pattern: /^\/orders\/([\w-]+)$/,
    handler: (db, m) => expandOrder(db.orders.find((o) => o.id === m[1]), db.products),
  },
  { pattern: /^\/products$/, handler: (db, _m, q) => queryProducts(db.products, db.orders, q) },
]

function middleware(req, res, next) {
  if (!req.url.startsWith("/api/") && req.url !== "/api") return next()

  const url = new URL(req.url, "http://localhost")
  const route = url.pathname.replace(/^\/api/, "") || "/"
  const query = Object.fromEntries(url.searchParams)
  const delay = Math.min(parseInt(query.delay, 10) || DEFAULT_LATENCY_MS, 5000)

  if (req.method !== "GET") return send(res, 405, { error: "Method not allowed" })

  setTimeout(() => {
    try {
      const db = loadDb()
      for (const { pattern, handler } of routes) {
        const match = route.match(pattern)
        if (!match) continue
        const result = handler(db, match, query)
        if (result == null) return send(res, 404, { error: "Not found" })
        return send(res, 200, result)
      }
      send(res, 404, { error: `No route for ${url.pathname}` })
    } catch (err) {
      send(res, 500, { error: "Mock API error", detail: String(err.message || err) })
    }
  }, delay)
}

export default function mockApi() {
  return {
    name: "orbit-mock-api",
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}
