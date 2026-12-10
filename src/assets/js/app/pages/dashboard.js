/**
 * Dashboard page: binds every widget to dataService.getDashboard().
 * One request → KPIs, revenue chart, category donut, top products,
 * recent orders, city revenue and order-status breakdown.
 */
import { dataService } from "../services/dataService.js"
import { $, $$, html, render, skeleton, showError, emptyState } from "../lib/dom.js"
import {
  setLocale,
  formatCurrency,
  formatCurrencyCompact,
  formatDate,
  formatKpi,
  formatMonth,
  formatMonthShort,
  formatNumber,
  formatPercent,
} from "../lib/format.js"
import { categoryStyle, STATUS_CLASS, STATUS_ICON } from "../lib/categories.js"
import { createChart, cssVar } from "../components/charts.js"
import { statusBadge } from "../components/orderStatus.js"

/* ------------------------------- widgets --------------------------------- */

function trend(change, unit = "%") {
  const up = change >= 0
  const value = unit === "pts" ? `${Math.abs(change).toFixed(2)} pts` : formatPercent(Math.abs(change))
  return html`<span class="orbit-trend ${up ? "up" : "down"}">
      <i class="bi bi-arrow-${up ? "up" : "down"}-short" aria-hidden="true"></i>${value}
      <span class="visually-hidden">${up ? "increase" : "decrease"}</span>
    </span>`
}

function renderKpis(kpis) {
  render(
    $("#kpi-cards"),
    kpis.map(
      (k) => html`<div class="col-6 col-xl-3">
        <div class="card orbit-kpi">
          <div class="card-body">
            <div class="stats-icon ${k.color}" aria-hidden="true"><i class="bi bi-${k.icon}"></i></div>
            <div class="min-w-0">
              <h6 class="orbit-kpi-label">${k.label}</h6>
              <div class="orbit-kpi-value" title="${formatKpi(k)}">${formatKpi(k)}</div>
              <div class="d-flex flex-wrap align-items-center gap-1 small text-muted">
                ${trend(k.change, k.changeUnit)} <span>vs ${formatMonthShort(k.previousMonth)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>`
    )
  )
}

function renderRevenueChart(monthlySales, months) {
  const rows = monthlySales.slice(-months)
  const total = rows.reduce((a, m) => a + m.revenue, 0)
  const target = rows.reduce((a, m) => a + m.target, 0)
  const vsTarget = ((total - target) / target) * 100
  render(
    $("#revenue-summary"),
    html`${formatCurrency(total)} in the last ${months} months ·
      <span class="${vsTarget >= 0 ? "text-success" : "text-danger"}">${vsTarget >= 0 ? "+" : "−"}${formatPercent(Math.abs(vsTarget))} vs target</span>`
  )

  createChart($("#chart-revenue"), {
    chart: { type: "line", height: 320, zoom: { enabled: false } },
    series: [
      { name: "Revenue", type: "column", data: rows.map((m) => m.revenue) },
      { name: "Target", type: "line", data: rows.map((m) => m.target) },
    ],
    colors: [cssVar("--bs-primary", "#0f766e"), "#f59e0b"],
    stroke: { width: [0, 3], curve: "smooth", dashArray: [0, 5] },
    plotOptions: { bar: { columnWidth: months > 6 ? "55%" : "35%", borderRadius: 6 } },
    markers: { size: [0, 4] },
    dataLabels: { enabled: false },
    xaxis: { categories: rows.map((m) => formatMonthShort(m.month)) },
    yaxis: { labels: { formatter: (v) => formatCurrencyCompact(v) } },
    tooltip: {
      shared: true,
      intersect: false,
      x: { formatter: (_v, { dataPointIndex }) => formatMonth(rows[dataPointIndex].month) },
      y: { formatter: (v) => formatCurrency(v) },
    },
    legend: { position: "top", horizontalAlign: "right" },
  })
}

function renderCategoryChart(rows) {
  const total = rows.reduce((a, r) => a + r.revenue, 0)
  createChart($("#chart-category"), {
    chart: { type: "donut", height: 320 },
    series: rows.map((r) => r.revenue),
    labels: rows.map((r) => r.category),
    colors: rows.map((r) => categoryStyle(r.category).color),
    stroke: { width: 2, colors: ["transparent"] },
    dataLabels: { enabled: false },
    legend: { position: "bottom" },
    tooltip: { y: { formatter: (v) => `${formatCurrency(v)} (${formatPercent((v / total) * 100)})` } },
    plotOptions: {
      pie: {
        donut: {
          size: "68%",
          labels: {
            show: true,
            total: { show: true, label: "Total", formatter: () => formatCurrencyCompact(total) },
            value: { formatter: (v) => formatCurrencyCompact(Number(v)) },
          },
        },
      },
    },
  })
}

function renderTopProducts(products) {
  if (!products.length) return render($("#top-products"), emptyState("No sales yet"))
  const max = Math.max(...products.map((p) => p.unitsSold), 1)
  render(
    $("#top-products"),
    products.map((p) => {
      const s = categoryStyle(p.category)
      return html`<div class="orbit-list-item">
        <span class="orbit-thumb" style="--orbit-tint:${s.color}" aria-hidden="true"><i class="bi bi-${s.icon}"></i></span>
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex justify-content-between gap-2">
            <span class="fw-bold text-truncate">${p.name}</span>
            <span class="fw-bold text-nowrap">${formatNumber(p.unitsSold)}</span>
          </div>
          <div class="d-flex justify-content-between gap-2 small text-muted mb-1">
            <span>${p.category}</span><span>${formatCurrencyCompact(p.revenue)}</span>
          </div>
          <div class="progress orbit-progress" role="progressbar" aria-label="${p.name} units sold"
            aria-valuenow="${p.unitsSold}" aria-valuemin="0" aria-valuemax="${max}">
            <div class="progress-bar" style="width:${(p.unitsSold / max) * 100}%;background-color:${s.color}"></div>
          </div>
        </div>
      </div>`
    })
  )
}

function renderRecentOrders(orders) {
  if (!orders.length) return render($("#recent-orders"), emptyState("No orders yet"))
  render(
    $("#recent-orders"),
    html`<div class="table-responsive">
      <table class="table table-hover orbit-table">
        <thead><tr>
          <th scope="col">Order</th>
          <th scope="col">Customer</th>
          <th scope="col" class="d-none d-md-table-cell">Date</th>
          <th scope="col" class="text-end">Total</th>
          <th scope="col">Status</th>
        </tr></thead>
        <tbody>${orders.map(
          (o) => html`<tr>
            <td class="text-nowrap"><a href="orders.html?q=${encodeURIComponent(o.id)}" class="fw-bold">${o.id}</a></td>
            <td><div class="fw-semibold text-nowrap">${o.customer.name}</div><div class="small text-muted">${o.customer.city}</div></td>
            <td class="d-none d-md-table-cell text-nowrap">${formatDate(o.date)}</td>
            <td class="text-end fw-bold text-nowrap">${formatCurrency(o.total)}</td>
            <td>${statusBadge(o.status)}</td>
          </tr>`
        )}</tbody>
      </table>
    </div>`
  )
}

function renderCityChart(rows) {
  createChart($("#chart-city"), {
    chart: { type: "bar", height: 300 },
    series: [{ name: "Revenue", data: rows.map((r) => r.revenue) }],
    colors: [cssVar("--bs-primary", "#0f766e")],
    plotOptions: { bar: { horizontal: true, borderRadius: 5, barHeight: "60%" } },
    dataLabels: { enabled: false },
    xaxis: {
      categories: rows.map((r) => r.city),
      labels: { formatter: (v) => formatCurrencyCompact(Number(v)) },
    },
    tooltip: {
      y: {
        formatter: (v, { dataPointIndex }) => `${formatCurrency(v)} · ${formatNumber(rows[dataPointIndex].orders)} orders`,
      },
    },
  })
}

function renderStatusBreakdown(rows) {
  const total = rows.reduce((a, r) => a + r.count, 0) || 1
  render(
    $("#status-breakdown"),
    html`<div class="progress-stacked mb-4" style="height:.75rem" aria-hidden="true">
        ${rows.map(
          (r) => html`<div class="progress" role="progressbar" style="width:${(r.count / total) * 100}%">
            <div class="progress-bar bg-${STATUS_CLASS[r.status]}"></div>
          </div>`
        )}
      </div>
      ${rows.map(
        (r) => html`<div class="orbit-list-item">
          <span class="orbit-thumb" style="--orbit-tint:var(--bs-${STATUS_CLASS[r.status]})" aria-hidden="true">
            <i class="bi bi-${STATUS_ICON[r.status]}"></i>
          </span>
          <a class="flex-grow-1 fw-semibold text-reset" href="orders.html?status=${encodeURIComponent(r.status)}">${r.status}</a>
          <span class="text-muted small">${formatPercent((r.count / total) * 100)}</span>
          <span class="fw-bold" style="min-width:2.5rem;text-align:right">${formatNumber(r.count)}</span>
        </div>`
      )}`
  )
}

/* ------------------------------- page boot ------------------------------- */

const widgetIds = ["#top-products", "#recent-orders", "#status-breakdown"]

async function load() {
  widgetIds.forEach((id) => render($(id), skeleton(5)))
  try {
    const [{ meta }, d] = await Promise.all([dataService.getMeta(), dataService.getDashboard()])
    setLocale(meta)

    render(
      $("#dashboard-period"),
      html`${meta.store} · Reporting month <strong>${formatMonth(meta.reportingMonth)}</strong>`
    )
    $$(".orbit-period-label").forEach((el) =>
      render(el, html`Orders from ${formatDate(d.period.from)} to ${formatDate(d.period.to)}`)
    )

    renderKpis(d.kpis)

    const range = $("#revenue-range")
    const selected = () => Number(range.querySelector("input:checked").value)
    renderRevenueChart(d.monthlySales, selected())
    range.onchange = () => renderRevenueChart(d.monthlySales, selected())

    renderCategoryChart(d.salesByCategory)
    renderTopProducts(d.topProducts)
    renderRecentOrders(d.recentOrders)
    renderCityChart(d.salesByCity)
    renderStatusBreakdown(d.statusBreakdown)
  } catch (err) {
    console.error("[dashboard]", err)
    showError($("#kpi-cards"), err, load)
    widgetIds.forEach((id) => render($(id), ""))
  }
}

load()
