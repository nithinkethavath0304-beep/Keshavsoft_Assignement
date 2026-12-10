/**
 * Products page: card grid bound to dataService.getProducts({ q, category, sort }).
 * Category chips are generated from the data (meta.categories), not hard-coded.
 */
import { dataService } from "../services/dataService.js"
import { $, html, render, emptyState, showError, debounce } from "../lib/dom.js"
import { setLocale, formatCurrency, formatCurrencyCompact, formatNumber } from "../lib/format.js"
import { categoryStyle } from "../lib/categories.js"

const state = { q: "", category: "", sort: "popular" }
const grid = $("#product-grid")
let chipsBuilt = false
let requestId = 0

const STOCK = {
  in: { label: "In stock", cls: "success" },
  low: { label: "Low stock", cls: "warning" },
  out: { label: "Out of stock", cls: "danger" },
}
const STOCK_BAR_MAX = 200 // stock bar is relative to a nominal full shelf

function stars(rating) {
  const full = Math.floor(rating)
  const half = rating - full >= 0.5
  return html`<span class="orbit-stars" aria-label="Rated ${rating} out of 5">${Array.from({ length: 5 }, (_, i) =>
    html`<i class="bi bi-star${i < full ? "-fill" : i === full && half ? "-half" : ""}" aria-hidden="true"></i>`
  )}</span>`
}

function productCard(p) {
  const s = categoryStyle(p.category)
  const st = STOCK[p.stockStatus]
  const pct = Math.min(100, (p.stock / STOCK_BAR_MAX) * 100)
  return html`<div class="col-12 col-sm-6 col-lg-4 col-xxl-3">
    <article class="card orbit-product">
      <div class="card-body d-flex flex-column">
        <div class="d-flex justify-content-between align-items-start mb-3">
          <span class="orbit-thumb" style="--orbit-tint:${s.color}" aria-hidden="true"><i class="bi bi-${s.icon}"></i></span>
          <span class="badge bg-light-${st.cls}">${st.label}</span>
        </div>
        <h5 class="mb-1 fs-6 fw-bold">${p.name}</h5>
        <div class="small text-muted mb-2">${p.id} · ${p.category}</div>
        <div class="d-flex align-items-center gap-2 mb-3">${stars(p.rating)}<span class="small text-muted">${p.rating.toFixed(1)}</span></div>
        <div class="orbit-product-price mb-3">${formatCurrency(p.price)}</div>

        <div class="mt-auto">
          <div class="d-flex justify-content-between small mb-1">
            <span class="text-muted">Stock</span><span class="fw-bold">${formatNumber(p.stock)} units</span>
          </div>
          <div class="progress orbit-progress mb-3" role="progressbar" aria-label="Stock level"
            aria-valuenow="${p.stock}" aria-valuemin="0" aria-valuemax="${STOCK_BAR_MAX}">
            <div class="progress-bar bg-${st.cls}" style="width:${pct}%"></div>
          </div>
          <div class="d-flex justify-content-between border-top pt-2 small">
            <span><span class="text-muted">Sold</span> <strong>${formatNumber(p.unitsSold)}</strong></span>
            <span><span class="text-muted">Revenue</span> <strong>${formatCurrencyCompact(p.revenue)}</strong></span>
          </div>
        </div>
      </div>
    </article>
  </div>`
}

function buildChips(categories) {
  if (chipsBuilt) return
  chipsBuilt = true
  const slug = (c) => (c ? c.toLowerCase().replace(/[^a-z0-9]+/g, "-") : "all")
  const chip = (value, label, icon) => html`
    <input type="radio" class="btn-check" name="category" id="cat-${slug(value)}" value="${value}" autocomplete="off" ${value === state.category ? "checked" : ""}>
    <label class="btn btn-sm btn-outline-primary" for="cat-${slug(value)}">${icon ? html`<i class="bi bi-${icon} me-1"></i>` : ""}${label}</label>`
  render(
    $("#category-chips"),
    html`${chip("", "All")}${categories.map((c) => chip(c, c, categoryStyle(c).icon))}`
  )
  $("#category-chips").addEventListener("change", (e) => {
    state.category = e.target.value
    load()
  })
}

function renderStockSummary(all) {
  const low = all.filter((p) => p.stockStatus === "low").length
  const out = all.filter((p) => p.stockStatus === "out").length
  render(
    $("#stock-summary"),
    html`<span class="badge bg-light-warning fs-6 fw-semibold"><i class="bi bi-exclamation-triangle me-1"></i>${low} low stock</span>
      <span class="badge bg-light-danger fs-6 fw-semibold"><i class="bi bi-x-octagon me-1"></i>${out} out of stock</span>`
  )
}

async function load() {
  const id = ++requestId
  render(
    grid,
    Array.from({ length: 4 }, () => html`<div class="col-12 col-sm-6 col-lg-4 col-xxl-3"><div class="card orbit-product"><div class="card-body placeholder-glow" aria-hidden="true">
      <span class="placeholder rounded mb-3" style="width:3.25rem;height:3.25rem"></span>
      <span class="placeholder col-9 d-block mb-2"></span><span class="placeholder col-5 d-block mb-4"></span>
      <span class="placeholder col-4 placeholder-lg d-block"></span></div></div></div>`)
  )
  try {
    const { data, meta } = await dataService.getProducts(state)
    if (id !== requestId) return
    buildChips(meta.categories)
    render($("#products-subtitle"), html`${formatNumber(meta.total)} product${meta.total === 1 ? "" : "s"}${state.category ? html` in <strong>${state.category}</strong>` : ""} · catalogue, stock and sales`)
    render(grid, data.length ? data.map(productCard) : html`<div class="col-12"><div class="card"><div class="card-body">${emptyState("No products match your search.", "box-seam")}</div></div></div>`)
  } catch (err) {
    if (id !== requestId) return
    console.error("[products]", err)
    render(grid, html`<div class="col-12" id="products-error"></div>`)
    showError($("#products-error"), err, load)
  }
}

$("#product-q").addEventListener("input", debounce((e) => {
  state.q = e.target.value.trim()
  load()
}, 250))
$("#product-sort").addEventListener("change", (e) => {
  state.sort = e.target.value
  load()
})

async function boot() {
  try {
    const { meta } = await dataService.getMeta()
    setLocale(meta)
  } catch {
    /* defaults are fine; load() shows the error */
  }
  load()
  // Stock summary always reflects the full catalogue, independent of filters
  dataService.getProducts({}).then(({ data }) => renderStockSummary(data)).catch(() => {})
}

boot()
