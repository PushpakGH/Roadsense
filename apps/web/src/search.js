export function normalizeSearch(raw = {}) {
  const next = {};
  if (typeof raw.q === "string" && raw.q.trim())
    next.q = raw.q.trim().slice(0, 100);
  if (
    ["pothole", "garbage", "streetlight", "water_leak"].includes(raw.category)
  )
    next.category = raw.category;
  if (
    ["submitted", "assigned", "in_progress", "resolved", "withdrawn"].includes(
      raw.status,
    )
  )
    next.status = raw.status;
  if (["priority", "newest", "oldest"].includes(raw.sort)) next.sort = raw.sort;
  const page = Number(raw.page);
  if (Number.isInteger(page) && page > 1 && page <= 100000) next.page = page;
  if (raw.next === "report") next.next = "report";
  return next;
}
