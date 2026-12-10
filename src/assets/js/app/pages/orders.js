/**
 * Orders page.
 * State (q, status, sort, dir, page, limit) lives in the URL query string, so
 * filters survive reloads, are shareable, and the top-bar search can deep-link here.
 * Every state change → dataService.getOrders(state) → re-render table + pagination.
 */
import { dataService } from "../services/dataService.js"
import { $, $$, html, render, raw, emptyState, showError, debounce } from "../lib/dom.js"
import { setLocale, formatCurrency, formatDate, formatNumber } from "../lib/format.js"
import { categoryStyle } from "../lib/categories.js"
import { statusBadge } from "../components/orderStatus.js"

const DEFAULTS = { q: "", status: "", sort: "date", dir: "desc", page: 1, limit: 10 }
const tbody = $("#orders-body")
const form = $("#orders-filters")

/* ------------------------------ URL state -------------------------------- */

function readState() {
  const p = new URLSearchParams(location.search)
  const state = { ...DEFAULTS }
  for (const key of Object.keys(DEFAULTS)) {
    if (p.has(key)) state[key] = typeof DEFAULTS[key] === "number" ? Number(p.get(key)) || DEFAULTS[key] : p.get(key)
  }
  return state
}

function writeState(state) {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(state)) if (v !== DEFAULTS[k] && v !== "") p.set(k, v)
  const qs = p.toString()
  history.replaceState(null, "", qs ? `?${qs}` : location.pathname)
}

let state = readState()
let requestId = 0 // ignore out-of-order responses when typing fast

/* ------------------------------ rendering -------------------------------- */

function syncControls() {
  form.q.value = state.q
  form.status.value = state.status
  form.limit.value = String(state.limit)
  // also mirror the query in the top-bar search box
  const top = document.querySelector(".orbit-search input[name=q]")
  if (top) top.value = state.q

  $$("th[data-sort]").forEach((th) => {
    const key = th.dataset.sort
    const active = state.sort === key
    th.setAttribute("aria-sort", active ? (state.dir === "asc" ? "ascending" : "descending") : "none")
    const label = th.dataset.label || (th.dataset.label = th.textContent.trim())
    const icon = active ? (state.dir === "asc" ? "caret-up-fill" : "caret-down-fill") : "chevron-expand"
    render(
      th,
      html`<button type="button" class="orbit-sort ${active ? "active" : ""}" data-sort-key="${key}">
          ${label}<i class="bi bi-${icon}" aria-hidden="true"></i>
        </button>`
    )
  })
}

function rowSkeleton(n) {
  return Array.from({ length: n }, () =>
    html`<tr class="placeholder-glow" aria-hidden="true">
      <td><span class="placeholder col-8"></span></td>
      <td><span class="placeholder col-8"></span></td>
      <td><span class="placeholder col-10"></span></td>
      <td class="d-none d-lg-table-cell"><span class="placeholder col-6"></span></td>
      <td class="d-none d-md-table-cell"><span class="placeholder col-4"></span></td>
      <td><span class="placeholder col-8"></span></td>
      <td><span class="placeholder col-7"></span></td>
    </tr>`
  ).join("")
}

function renderRows(rows) {
  if (!rows.length) {
    render(tbody, html`<tr><td colspan="7">${emptyState("No orders match these filters.", "search")}</td></tr>`)
    return
  }
  render(
    tbody,
    rows.map((o) => {
      const units = o.items.reduce((a, i) => a + i.qty, 0)
      return html`<tr data-order-id="${o.id}" tabindex="0" aria-label="Open order ${o.id}">
        <td class="fw-bold text-primary text-nowrap">${o.id}</td>
        <td class="text-nowrap">${formatDate(o.date)}</td>
        <td>
          <div class="fw-semibold text-nowrap">${o.customer.name}</div>
          <div class="small text-muted d-none d-sm-block">${o.customer.email}</div>
        </td>
        <td class="d-none d-lg-table-cell">${o.customer.city}</td>
        <td class="d-none d-md-table-cell text-end">${formatNumber(units)}</td>
        <td class="text-end fw-bold text-nowrap">${formatCurrency(o.total)}</td>
        <td>${statusBadge(o.status)}</td>
      </tr>`
    })
  )
}

/** Compact page list: 1 … 4 5 [6] 7 8 … 20 */
function pageList(page, pages) {
  const set = new Set([1, pages, page, page - 1, page + 1, page - 2, page + 2])
  const list = [...set].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b)
  const out = []
  list.forEach((p, i) => {
    if (i && p - list[i - 1] > 1) out.push("…")
    out.push(p)
  })
  return out
}

function renderPagination({ page, pages, total, limit }) {
  const from = total ? (page - 1) * limit + 1 : 0
  const to = Math.min(page * limit, total)
  render($("#orders-summary"), html`Showing <strong>${from}–${to}</strong> of <strong>${formatNumber(total)}</strong> orders`)

  const item = (label, target, { disabled = false, active = false, aria = "" } = {}) =>
    html`<li class="page-item ${disabled ? "disabled" : ""} ${active ? "active" : ""}">
      ${disabled || active
        ? html`<span class="page-link" ${raw(active ? 'aria-current="page"' : "")}>${label}</span>`
        : html`<a class="page-link" href="#" data-page="${target}" aria-label="${aria || `Page ${target}`}">${label}</a>`}
    </li>`

  render(
    $("#orders-pagination"),
    pages <= 1
      ? ""
      : html`${item(raw('<i class="bi bi-chevron-left"></i>'), page - 1, { disabled: page === 1, aria: "Previous page" })}
          ${pageList(page, pages).map((p) => (p === "…" ? item("…", 0, { disabled: true }) : item(p, p, { active: p === page })))}
          ${item(raw('<i class="bi bi-chevron-right"></i>'), page + 1, { disabled: page === pages, aria: "Next page" })}`
  )
}

/* ------------------------------ data flow -------------------------------- */

async function load() {
  const id = ++requestId
  syncControls()
  writeState(state)
  render(tbody, rowSkeleton(Math.min(state.limit, 10)))
  try {
    const { data, meta } = await dataService.getOrders(state)
    if (id !== requestId) return // a newer request is in flight
    state.page = meta.page // server may clamp out-of-range pages
    writeState(state)
    renderRows(data)
    renderPagination(meta)
  } catch (err) {
    if (id !== requestId) return
    console.error("[orders]", err)
    render(tbody, html`<tr><td colspan="7" id="orders-error"></td></tr>`)
    showError($("#orders-error"), err, load)
    render($("#orders-pagination"), "")
    render($("#orders-summary"), "")
  }
}

function update(patch) {
  state = { ...state, ...patch }
  load()
}

/* ------------------------------ order modal ------------------------------ */

const modalEl = $("#order-modal")
const modal = window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(modalEl) : null

async function openOrder(id) {
  render($("#order-modal-title"), html`Order ${id}`)
  render($("#order-modal-body"), html`<div class="text-center py-5"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading…</span></div></div>`)
  modal?.show()
  try {
    const o = await dataService.getOrder(id)
    const units = o.items.reduce((a, i) => a + i.qty, 0)
    render(
      $("#order-modal-body"),
      html`<div class="row g-3 mb-4">
          <div class="col-sm-6">
            <div class="small text-muted">Customer</div>
            <div class="fw-bold">${o.customer.name}</div>
            <div class="small"><a href="mailto:${o.customer.email}">${o.customer.email}</a></div>
            <div class="small text-muted"><i class="bi bi-geo-alt me-1"></i>${o.customer.city}</div>
          </div>
          <div class="col-6 col-sm-3">
            <div class="small text-muted">Placed on</div>
            <div class="fw-bold">${formatDate(o.date)}</div>
            <div class="small text-muted">${o.payment}</div>
          </div>
          <div class="col-6 col-sm-3">
            <div class="small text-muted mb-1">Status</div>
            ${statusBadge(o.status)}
          </div>
        </div>
        <div class="table-responsive">
          <table class="table orbit-table">
            <thead><tr><th>Product</th><th class="text-end">Qty</th><th class="text-end">Price</th><th class="text-end">Subtotal</th></tr></thead>
            <tbody>${o.items.map((it) => {
              const s = categoryStyle(it.product.category)
              return html`<tr>
                <td><div class="d-flex align-items-center gap-2">
                  <span class="orbit-thumb" style="--orbit-tint:${s.color};width:2rem;height:2rem;font-size:.95rem" aria-hidden="true"><i class="bi bi-${s.icon}"></i></span>
                  <div><div class="fw-semibold">${it.product.name}</div><div class="small text-muted">${it.product.id} · ${it.product.category}</div></div>
                </div></td>
                <td class="text-end">${it.qty}</td>
                <td class="text-end text-nowrap">${formatCurrency(it.price)}</td>
                <td class="text-end text-nowrap fw-semibold">${formatCurrency(it.lineTotal)}</td>
              </tr>`
            })}</tbody>
            <tfoot><tr>
              <th colspan="3" class="text-end">Total · ${formatNumber(units)} item${units === 1 ? "" : "s"}</th>
              <th class="text-end fs-6 text-nowrap">${formatCurrency(o.total)}</th>
            </tr></tfoot>
          </table>
        </div>`
    )
  } catch (err) {
    showError($("#order-modal-body"), err, () => openOrder(id))
  }
}

/* ------------------------------ events ----------------------------------- */

form.q.addEventListener("input", debounce(() => update({ q: form.q.value.trim(), page: 1 }), 300))
form.status.addEventListener("change", () => update({ status: form.status.value, page: 1 }))
form.limit.addEventListener("change", () => update({ limit: Number(form.limit.value), page: 1 }))
$("#filter-reset").addEventListener("click", () => update({ ...DEFAULTS }))

$("thead").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-sort-key]")
  if (!btn) return
  const key = btn.dataset.sortKey
  const dir = state.sort === key && state.dir === "desc" ? "asc" : "desc"
  update({ sort: key, dir, page: 1 })
})

$("#orders-pagination").addEventListener("click", (e) => {
  const a = e.target.closest("[data-page]")
  if (!a) return
  e.preventDefault()
  update({ page: Number(a.dataset.page) })
  $(".orbit-table").scrollIntoView({ behavior: "smooth", block: "start" })
})

tbody.addEventListener("click", (e) => {
  const tr = e.target.closest("tr[data-order-id]")
  if (tr) openOrder(tr.dataset.orderId)
})
tbody.addEventListener("keydown", (e) => {
  const tr = e.target.closest("tr[data-order-id]")
  if (tr && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault()
    openOrder(tr.dataset.orderId)
  }
})

// Top-bar search on this page filters in place instead of reloading
document.querySelector(".orbit-search")?.addEventListener("submit", (e) => {
  e.preventDefault()
  update({ q: e.target.q.value.trim(), page: 1 })
})

/* ------------------------------ boot ------------------------------------- */

dataService
  .getMeta()
  .then(({ meta }) => setLocale(meta))
  .catch(() => {}) // locale falls back to defaults; table load reports errors itself
  .finally(load)
