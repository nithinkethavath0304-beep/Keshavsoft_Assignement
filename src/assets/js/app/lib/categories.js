/** Visual identity for each product category (icon + colour), used by charts, lists and cards. */
const CATEGORY_STYLE = {
  Electronics: { icon: "cpu", color: "#0f766e" },
  "Home & Kitchen": { icon: "cup-hot", color: "#f59e0b" },
  Fashion: { icon: "bag-heart", color: "#8b5cf6" },
  Beauty: { icon: "droplet-half", color: "#ec4899" },
  Sports: { icon: "bicycle", color: "#0ea5e9" },
  Books: { icon: "book", color: "#64748b" },
}
const FALLBACK = { icon: "tag", color: "#94a3b8" }

export const categoryStyle = (name) => CATEGORY_STYLE[name] || FALLBACK

/** Bootstrap contextual class for each order status. */
export const STATUS_CLASS = {
  Delivered: "success",
  Shipped: "info",
  Processing: "warning",
  Cancelled: "danger",
}
export const STATUS_ICON = {
  Delivered: "check2-circle",
  Shipped: "truck",
  Processing: "hourglass-split",
  Cancelled: "x-circle",
}
