/**
 * Tiny DOM helpers: safe HTML templating, loading/empty/error states, debounce.
 */

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }

/** Escape a value for safe insertion into HTML. */
export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ESC[c])

/**
 * Tagged template that escapes every interpolated value unless it was produced
 * by html`` itself (or wrapped with raw()). Arrays are joined.
 *   el.innerHTML = html`<td>${order.customer.name}</td>`
 */
class SafeHtml {
  constructor(value) {
    this.value = value
  }
  toString() {
    return this.value
  }
}
export const raw = (s) => new SafeHtml(String(s))

export function html(strings, ...values) {
  const out = strings.reduce((acc, str, i) => {
    const v = values[i - 1]
    const piece = Array.isArray(v)
      ? v.map((x) => (x instanceof SafeHtml ? x.value : esc(x))).join("")
      : v instanceof SafeHtml
        ? v.value
        : esc(v)
    return acc + piece + str
  })
  return new SafeHtml(out)
}

export const $ = (sel, root = document) => root.querySelector(sel)
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]

/** Render html`` output (or an array of it) into an element. */
export function render(el, content) {
  if (!el) return
  el.innerHTML = Array.isArray(content) ? content.join("") : String(content ?? "")
}

/** Placeholder lines shown while data loads (Bootstrap 5 placeholders). */
export function skeleton(lines = 3) {
  const widths = [9, 7, 11, 6, 8, 10]
  return html`<div class="placeholder-glow" aria-hidden="true">${Array.from({ length: lines }, (_, i) =>
    html`<span class="placeholder col-${widths[i % widths.length]} rounded mb-2 d-block"></span>`
  )}</div><span class="visually-hidden">Loading…</span>`
}

export function emptyState(message, icon = "inbox") {
  return html`<div class="orbit-empty text-center text-muted py-5">
      <i class="bi bi-${icon} fs-1 d-block mb-2"></i>
      <p class="mb-0">${message}</p>
    </div>`
}

/**
 * Error panel with a Retry button. `onRetry` is attached after render.
 */
export function showError(el, err, onRetry) {
  if (!el) return
  const isApi = /api/i.test(err?.url || "")
  render(
    el,
    html`<div class="alert alert-light-danger d-flex flex-column flex-sm-row align-items-sm-center gap-2 mb-0" role="alert">
        <div class="flex-grow-1">
          <i class="bi bi-exclamation-circle me-1"></i>
          <strong>Couldn’t load data.</strong> ${err?.message || "Unknown error"}
          ${isApi ? html`<div class="small mt-1">The mock API only runs with <code>npm run dev</code> or <code>npm run preview</code>. You can switch to the JSON source from the user menu.</div>` : ""}
        </div>
        ${onRetry ? html`<button type="button" class="btn btn-sm btn-danger" data-retry>Retry</button>` : ""}
      </div>`
  )
  el.querySelector("[data-retry]")?.addEventListener("click", onRetry)
}

export function debounce(fn, wait = 250) {
  let t
  return (...args) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...args), wait)
  }
}
