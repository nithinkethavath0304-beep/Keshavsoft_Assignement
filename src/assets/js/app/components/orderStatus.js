import { html } from "../lib/dom.js"
import { STATUS_CLASS, STATUS_ICON } from "../lib/categories.js"

/** Coloured status pill used by the dashboard, orders table and order modal. */
export function statusBadge(status) {
  const cls = STATUS_CLASS[status] || "secondary"
  return html`<span class="badge bg-light-${cls} orbit-status">
      <i class="bi bi-${STATUS_ICON[status] || "circle"}" aria-hidden="true"></i>${status}
    </span>`
}
