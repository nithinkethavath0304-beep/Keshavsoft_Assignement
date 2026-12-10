/**
 * Pure data functions shared by:
 *   - the browser data service (JSON mode: data.json is fetched once and queried client-side)
 *   - the Vite mock API middleware (API mode: the same logic runs "server-side")
 *
 * Keeping one implementation guarantees both data sources return identical shapes.
 * No DOM access here — this file must also run in Node.
 */

export const ORDER_STATUSES = ["Delivered", "Shipped", "Processing", "Cancelled"]

const sum = (arr, fn) => arr.reduce((acc, x) => acc + fn(x), 0)

const pctChange = (current, previous) =>
  previous ? ((current - previous) / previous) * 100 : 0

/* ----------------------------------------------------------------------------
 * Orders: search, filter, sort, paginate
 * ------------------------------------------------------------------------- */

const ORDER_SORTERS = {
  id: (o) => o.id,
  date: (o) => o.date,
  customer: (o) => o.customer.name.toLowerCase(),
  city: (o) => o.customer.city,
  items: (o) => sum(o.items, (i) => i.qty),
  total: (o) => o.total,
  status: (o) => o.status,
}

/**
 * @param {Array} orders
 * @param {{q?:string,status?:string,sort?:string,dir?:'asc'|'desc',page?:number,limit?:number}} params
 * @returns {{data:Array, meta:{total:number,page:number,limit:number,pages:number}}}
 */
export function queryOrders(orders, params = {}) {
  const q = (params.q || "").trim().toLowerCase()
  const status = params.status || ""
  const sortKey = ORDER_SORTERS[params.sort] ? params.sort : "date"
  const dir = params.dir === "asc" ? 1 : -1
  const limit = clampInt(params.limit, 1, 100, 10)

  let rows = orders.filter((o) => {
    if (status && o.status !== status) return false
    if (!q) return true
    return (
      o.id.toLowerCase().includes(q) ||
      o.customer.name.toLowerCase().includes(q) ||
      o.customer.email.toLowerCase().includes(q) ||
      o.customer.city.toLowerCase().includes(q)
    )
  })

  const key = ORDER_SORTERS[sortKey]
  rows = [...rows].sort((a, b) => {
    const ka = key(a)
    const kb = key(b)
    if (ka < kb) return -1 * dir
    if (ka > kb) return 1 * dir
    return a.id < b.id ? 1 : -1 // stable tie-break: newest id first
  })

  const total = rows.length
  const pages = Math.max(1, Math.ceil(total / limit))
  const page = clampInt(params.page, 1, pages, 1)
  const data = rows.slice((page - 1) * limit, page * limit)

  return { data, meta: { total, page, limit, pages, sort: sortKey, dir: dir === 1 ? "asc" : "desc" } }
}

/** Attaches product details to each line item of one order. */
export function expandOrder(order, products) {
  if (!order) return null
  const byId = indexBy(products, "id")
  return {
    ...order,
    items: order.items.map((it) => ({
      ...it,
      product: byId[it.productId] || { id: it.productId, name: "Unknown product", category: "—" },
      lineTotal: it.qty * it.price,
    })),
  }
}

/* ----------------------------------------------------------------------------
 * Products
 * ------------------------------------------------------------------------- */

export function stockStatus(stock) {
  if (stock <= 0) return "out"
  if (stock < 20) return "low"
  return "in"
}

/**
 * Products enriched with units sold / revenue from the orders list.
 * @param {{q?:string, category?:string, sort?:'popular'|'price-asc'|'price-desc'|'rating'|'stock'}} params
 */
export function queryProducts(products, orders, params = {}) {
  const sales = productSales(orders)
  const q = (params.q || "").trim().toLowerCase()
  const category = params.category || ""

  let rows = products
    .map((p) => ({
      ...p,
      unitsSold: sales[p.id]?.units || 0,
      revenue: sales[p.id]?.revenue || 0,
      stockStatus: stockStatus(p.stock),
    }))
    .filter((p) => (!category || p.category === category) && (!q || p.name.toLowerCase().includes(q)))

  const sorters = {
    popular: (a, b) => b.unitsSold - a.unitsSold,
    "price-asc": (a, b) => a.price - b.price,
    "price-desc": (a, b) => b.price - a.price,
    rating: (a, b) => b.rating - a.rating,
    stock: (a, b) => a.stock - b.stock,
  }
  rows.sort(sorters[params.sort] || sorters.popular)

  const categories = [...new Set(products.map((p) => p.category))]
  return { data: rows, meta: { total: rows.length, categories } }
}

/* ----------------------------------------------------------------------------
 * Dashboard aggregates
 * ------------------------------------------------------------------------- */

function productSales(orders) {
  const out = {}
  for (const o of orders) {
    if (o.status === "Cancelled") continue
    for (const it of o.items) {
      out[it.productId] ??= { units: 0, revenue: 0 }
      out[it.productId].units += it.qty
      out[it.productId].revenue += it.qty * it.price
    }
  }
  return out
}

/** KPI cards: reporting month vs previous month, from `monthlySales`. */
export function computeKpis(monthlySales) {
  const cur = monthlySales[monthlySales.length - 1]
  const prev = monthlySales[monthlySales.length - 2] || cur
  const aov = (m) => (m.orders ? m.revenue / m.orders : 0)
  const conv = (m) => (m.visitors ? (m.orders / m.visitors) * 100 : 0)

  return [
    { key: "revenue", label: "Revenue", value: cur.revenue, format: "currency", change: pctChange(cur.revenue, prev.revenue), icon: "currency-rupee", color: "teal" },
    { key: "orders", label: "Orders", value: cur.orders, format: "number", change: pctChange(cur.orders, prev.orders), icon: "bag-check", color: "blue" },
    { key: "aov", label: "Avg. order value", value: aov(cur), format: "currency", change: pctChange(aov(cur), aov(prev)), icon: "receipt", color: "purple" },
    { key: "conversion", label: "Conversion rate", value: conv(cur), format: "percent", change: conv(cur) - conv(prev), changeUnit: "pts", icon: "graph-up-arrow", color: "orange" },
  ].map((k) => ({ ...k, month: cur.month, previousMonth: prev.month }))
}

export function salesByCategory(orders, products) {
  const byId = indexBy(products, "id")
  const totals = {}
  for (const o of orders) {
    if (o.status === "Cancelled") continue
    for (const it of o.items) {
      const cat = byId[it.productId]?.category || "Other"
      totals[cat] = (totals[cat] || 0) + it.qty * it.price
    }
  }
  return Object.entries(totals)
    .map(([category, revenue]) => ({ category, revenue }))
    .sort((a, b) => b.revenue - a.revenue)
}

export function topProducts(orders, products, limit = 5) {
  return queryProducts(products, orders, { sort: "popular" }).data.slice(0, limit)
}

export function salesByCity(orders) {
  const totals = {}
  for (const o of orders) {
    if (o.status === "Cancelled") continue
    const c = o.customer.city
    totals[c] ??= { city: c, revenue: 0, orders: 0 }
    totals[c].revenue += o.total
    totals[c].orders += 1
  }
  return Object.values(totals).sort((a, b) => b.revenue - a.revenue)
}

export function statusBreakdown(orders) {
  return ORDER_STATUSES.map((status) => ({
    status,
    count: orders.filter((o) => o.status === status).length,
  }))
}

/** Everything the dashboard page needs, in one payload. */
export function buildDashboard(db) {
  const { orders, products, monthlySales } = db
  return {
    kpis: computeKpis(monthlySales),
    monthlySales,
    salesByCategory: salesByCategory(orders, products),
    topProducts: topProducts(orders, products, 5),
    salesByCity: salesByCity(orders),
    statusBreakdown: statusBreakdown(orders),
    recentOrders: queryOrders(orders, { sort: "date", dir: "desc", limit: 6 }).data,
    period: { from: orders[orders.length - 1]?.date, to: orders[0]?.date },
  }
}

/* ----------------------------------------------------------------------------
 * helpers
 * ------------------------------------------------------------------------- */

function indexBy(arr, key) {
  return Object.fromEntries(arr.map((x) => [x[key], x]))
}

function clampInt(value, min, max, fallback) {
  const n = parseInt(value, 10)
  if (Number.isNaN(n)) return fallback
  return Math.min(max, Math.max(min, n))
}
