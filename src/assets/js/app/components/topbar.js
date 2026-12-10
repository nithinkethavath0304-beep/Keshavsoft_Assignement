/**
 * Top bar: user menu, notifications dropdown and data-source switch.
 * Loaded from the master layout, so it runs on every page.
 */
import { dataService, dataSource } from "../services/dataService.js"
import { setDataSource } from "../config.js"
import { $, html, render } from "../lib/dom.js"
import { formatRelative, initials, setLocale } from "../lib/format.js"

const READ_KEY = "orbit.readNotifications"

function readIds() {
  try {
    return new Set(JSON.parse(localStorage.getItem(READ_KEY) || "[]"))
  } catch {
    return new Set()
  }
}
function saveReadIds(ids) {
  try {
    localStorage.setItem(READ_KEY, JSON.stringify([...ids]))
  } catch {
    /* storage unavailable: read state just won't persist */
  }
}

function renderSourceSwitch() {
  const badge = $("#data-source-badge")
  if (badge) {
    badge.textContent = dataSource === "api" ? "API" : "JSON"
    badge.title = dataSource === "api" ? "Data from REST endpoints (/api/*)" : "Data from data/data.json"
  }
  document.querySelectorAll("[data-source-option]").forEach((btn) => {
    const active = btn.dataset.sourceOption === dataSource
    btn.classList.toggle("active", active)
    btn.setAttribute("aria-pressed", String(active))
    btn.addEventListener("click", (e) => {
      e.preventDefault()
      if (!active) setDataSource(btn.dataset.sourceOption)
    })
  })
}

function renderUser(user) {
  render($("#user-name"), html`${user.name}`)
  render($("#user-role"), html`${user.role}`)
  render($("#user-avatar"), html`${initials(user.name)}`)
  render($("#user-menu-name"), html`Hello, ${user.name.split(" ")[0]}!`)
}

function renderNotifications(items, now) {
  const list = $("#notification-list")
  const counter = $("#notification-count")
  if (!list) return
  const read = readIds()
  const isUnread = (n) => !n.read && !read.has(n.id)
  const unread = items.filter(isUnread).length

  if (counter) {
    counter.textContent = unread
    counter.classList.toggle("d-none", unread === 0)
    counter.closest("button")?.setAttribute("aria-label", `Notifications, ${unread} unread`)
  }

  const sorted = [...items].sort((a, b) => new Date(b.time) - new Date(a.time))
  render(
    list,
    sorted.length
      ? sorted.map(
          (n) => html`<li>
            <a class="dropdown-item orbit-notification ${isUnread(n) ? "unread" : ""}" href="#" data-id="${n.id}">
              <span class="orbit-notification-icon bg-light-${n.type} text-${n.type}"><i class="bi bi-${n.icon}"></i></span>
              <span class="flex-grow-1 min-w-0">
                <span class="d-block fw-bold text-truncate">${n.title}</span>
                <span class="d-block small text-muted text-wrap">${n.text}</span>
                <span class="d-block small text-muted mt-1">${formatRelative(n.time, now)}</span>
              </span>
            </a>
          </li>`
        ).join("")
      : html`<li class="px-3 py-4 text-center text-muted small">You’re all caught up.</li>`
  )

  list.querySelectorAll("[data-id]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault()
      read.add(Number(a.dataset.id))
      saveReadIds(read)
      renderNotifications(items, now)
    })
  )
}

async function initTopbar() {
  renderSourceSwitch()
  try {
    const { meta, user, notifications } = await dataService.getMeta()
    setLocale(meta)
    renderUser(user)
    // Relative times are computed against the dataset timestamp so the sample data reads naturally
    const now = new Date(meta.generatedAt)
    renderNotifications(notifications, now)
    $("#notification-mark-all")?.addEventListener("click", (e) => {
      e.preventDefault()
      const read = readIds()
      notifications.forEach((n) => read.add(n.id))
      saveReadIds(read)
      renderNotifications(notifications, now)
    })
  } catch (err) {
    render($("#notification-list"), html`<li class="px-3 py-3 small text-danger">Couldn’t load notifications.</li>`)
    console.warn("[topbar]", err)
  }
}

initTopbar()
