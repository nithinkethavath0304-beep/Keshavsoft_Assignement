/**
 * Runtime configuration for the data layer.
 *
 * Data source resolution order (first match wins):
 *   1. `?source=json|api` in the URL      (also remembered in localStorage)
 *   2. localStorage `orbit.dataSource`     (set by the switch in the user menu)
 *   3. window.ORBIT_CONFIG.source          (set in HTML before scripts, e.g. per deployment)
 *   4. "json"                              (default — works on any static host)
 *
 * API base URL: window.ORBIT_CONFIG.apiBase, default "/api" (served by the Vite mock API
 * in `npm run dev` / `npm run preview`). Point it at a real backend with the same contract.
 */

const STORAGE_KEY = "orbit.dataSource"
const VALID = ["json", "api"]

const overrides = window.ORBIT_CONFIG || {}

function safeStorage(fn, fallback = null) {
  try {
    return fn()
  } catch {
    return fallback
  }
}

function resolveSource() {
  const fromUrl = new URLSearchParams(window.location.search).get("source")
  if (VALID.includes(fromUrl)) {
    safeStorage(() => localStorage.setItem(STORAGE_KEY, fromUrl))
    return fromUrl
  }
  const stored = safeStorage(() => localStorage.getItem(STORAGE_KEY))
  if (VALID.includes(stored)) return stored
  if (VALID.includes(overrides.source)) return overrides.source
  return "json"
}

export const config = Object.freeze({
  source: resolveSource(),
  jsonUrl: overrides.jsonUrl || "data/data.json",
  apiBase: (overrides.apiBase || "/api").replace(/\/$/, ""),
  requestTimeoutMs: overrides.requestTimeoutMs || 8000,
})

export function setDataSource(source) {
  if (!VALID.includes(source)) return
  safeStorage(() => localStorage.setItem(STORAGE_KEY, source))
  // Drop ?source= so the stored choice wins after reload
  const url = new URL(window.location.href)
  url.searchParams.delete("source")
  window.location.href = url.toString()
}
