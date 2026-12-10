/**
 * ApexCharts wrapper that keeps every chart in sync with Mazer's light/dark toggle.
 * ApexCharts is loaded as a global (<script src="assets/extensions/apexcharts/...">).
 */
const charts = new Set()

const isDark = () => document.documentElement.getAttribute("data-bs-theme") === "dark"

export function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || fallback
}

function themeOptions() {
  const dark = isDark()
  return {
    theme: { mode: dark ? "dark" : "light" },
    chart: { background: "transparent", foreColor: dark ? "#a6a8c1" : "#6b7c8f" },
    grid: { borderColor: dark ? "#2b2b40" : "#e7edf3" },
    tooltip: { theme: dark ? "dark" : "light" },
  }
}

/** Deep-ish merge for the few nested keys we override. */
function withTheme(options) {
  const t = themeOptions()
  return {
    ...options,
    theme: t.theme,
    chart: { fontFamily: "inherit", toolbar: { show: false }, ...options.chart, ...t.chart },
    grid: { ...options.grid, ...t.grid },
    tooltip: { ...options.tooltip, ...t.tooltip },
  }
}

/**
 * Create (or replace) a chart in `el`.
 * @returns {ApexCharts}
 */
export function createChart(el, options) {
  if (!window.ApexCharts) throw new Error("ApexCharts is not loaded on this page")
  if (el._chart) {
    el._chart.destroy()
    charts.delete(el._chart)
  }
  el.innerHTML = ""
  const chart = new window.ApexCharts(el, withTheme(options))
  chart.render()
  el._chart = chart
  charts.add(chart)
  return chart
}

// Re-theme all charts when the dark-mode switch flips <html data-bs-theme>
new MutationObserver(() => {
  const t = themeOptions()
  charts.forEach((c) => c.updateOptions(t, false, false))
}).observe(document.documentElement, { attributes: true, attributeFilter: ["data-bs-theme"] })
