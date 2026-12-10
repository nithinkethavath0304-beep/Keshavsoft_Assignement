/**
 * Locale-aware formatters. Locale and currency come from data.json `meta`
 * (call setLocale() once meta is loaded); defaults match the sample data.
 */
let locale = "en-IN"
let currency = "INR"
let fmt = build()

function build() {
  return {
    currency: new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }),
    currencyCompact: new Intl.NumberFormat(locale, { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }),
    number: new Intl.NumberFormat(locale),
    percent: new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }),
    date: new Intl.DateTimeFormat(locale, { day: "2-digit", month: "short", year: "numeric" }),
    month: new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }),
    monthShort: new Intl.DateTimeFormat(locale, { month: "short" }),
    relative: new Intl.RelativeTimeFormat(locale, { numeric: "auto" }),
  }
}

export function setLocale(meta = {}) {
  locale = meta.locale || locale
  currency = meta.currency || currency
  fmt = build()
}

export const formatCurrency = (v) => fmt.currency.format(v)
export const formatCurrencyCompact = (v) => fmt.currencyCompact.format(v)
export const formatNumber = (v) => fmt.number.format(v)
export const formatPercent = (v) => `${fmt.percent.format(v)}%`

// "2026-11-30" is parsed as local midnight (not UTC) to avoid off-by-one dates
const parseDate = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`) : new Date(iso))
const parseMonth = (ym) => new Date(`${ym}-01T00:00:00`)

export const formatDate = (iso) => fmt.date.format(parseDate(iso))
export const formatMonth = (ym) => fmt.month.format(parseMonth(ym))
export const formatMonthShort = (ym) => fmt.monthShort.format(parseMonth(ym))

/** "3 hours ago", relative to `now` (defaults to the dataset's generatedAt for stable demos). */
export function formatRelative(iso, now = new Date()) {
  const diffSec = (parseDate(iso) - now) / 1000
  const units = [
    ["year", 31536000],
    ["month", 2592000],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ]
  for (const [unit, sec] of units) {
    if (Math.abs(diffSec) >= sec) return fmt.relative.format(Math.round(diffSec / sec), unit)
  }
  return "just now"
}

/** Formats a KPI value according to its `format` field. */
export function formatKpi(kpi) {
  switch (kpi.format) {
    case "currency":
      return formatCurrency(kpi.value)
    case "percent":
      return formatPercent(kpi.value)
    default:
      return formatNumber(kpi.value)
  }
}

export function initials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("")
}
