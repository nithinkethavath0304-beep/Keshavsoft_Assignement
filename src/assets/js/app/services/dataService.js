/**
 * DataService — the only module that knows where data comes from.
 *
 * Pages and components call these async methods and never touch fetch() directly,
 * so switching between the static JSON file and the REST endpoints is a config change.
 *
 *   JSON mode : GET data/data.json once (cached), then query it in the browser with lib/query.js
 *   API mode  : GET {apiBase}/meta, /dashboard, /orders, /orders/:id, /products
 */
import { config } from "../config.js"
import {
  buildDashboard,
  expandOrder,
  queryOrders,
  queryProducts,
} from "../lib/query.js"

export class DataError extends Error {
  constructor(message, { status, url } = {}) {
    super(message)
    this.name = "DataError"
    this.status = status
    this.url = url
  }
}

async function fetchJson(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs)
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal })
    if (!res.ok) throw new DataError(`Request failed (${res.status})`, { status: res.status, url })
    const type = res.headers.get("content-type") || ""
    if (!type.includes("json")) {
      throw new DataError("The server did not return JSON — is the API running?", { status: res.status, url })
    }
    return await res.json()
  } catch (err) {
    if (err instanceof DataError) throw err
    if (err.name === "AbortError") throw new DataError("Request timed out", { url })
    throw new DataError("Network error — could not reach the data source", { url })
  } finally {
    clearTimeout(timer)
  }
}

function toQuery(params = {}) {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") qs.set(k, v)
  })
  const s = qs.toString()
  return s ? `?${s}` : ""
}

/* ---------------------------- JSON file source ---------------------------- */

class JsonSource {
  #db = null

  db() {
    // Cache the promise (not the result) so parallel callers share one request
    this.#db ??= fetchJson(config.jsonUrl).catch((err) => {
      this.#db = null // allow retry after a failure
      throw err
    })
    return this.#db
  }

  async getMeta() {
    const { meta, user, notifications } = await this.db()
    return { meta, user, notifications }
  }

  async getDashboard() {
    return buildDashboard(await this.db())
  }

  async getOrders(params) {
    return queryOrders((await this.db()).orders, params)
  }

  async getOrder(id) {
    const db = await this.db()
    const order = expandOrder(db.orders.find((o) => o.id === id), db.products)
    if (!order) throw new DataError(`Order ${id} not found`, { status: 404 })
    return order
  }

  async getProducts(params) {
    const db = await this.db()
    return queryProducts(db.products, db.orders, params)
  }
}

/* ------------------------------ REST API source --------------------------- */

class ApiSource {
  #metaPromise = null
  url(path, params) {
    return `${config.apiBase}${path}${toQuery(params)}`
  }
  getMeta() {
    this.#metaPromise ??= fetchJson(this.url("/meta")).catch((err) => {
      this.#metaPromise = null
      throw err
    })
    return this.#metaPromise
  }
  getDashboard() {
    return fetchJson(this.url("/dashboard"))
  }
  getOrders(params) {
    return fetchJson(this.url("/orders", params))
  }
  getOrder(id) {
    return fetchJson(this.url(`/orders/${encodeURIComponent(id)}`))
  }
  getProducts(params) {
    return fetchJson(this.url("/products", params))
  }
}

export const dataService = config.source === "api" ? new ApiSource() : new JsonSource()
export const dataSource = config.source
