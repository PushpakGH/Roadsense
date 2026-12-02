import { previewInsights, previewHotspots, previewTriage } from "./previewMetrics";
import { screenedText } from "./publicText";
export const categories = {
  pothole: "Pothole",
  garbage: "Garbage",
  streetlight: "Streetlight",
  water_leak: "Water leak",
};
export const statuses = {
  submitted: "Submitted",
  assigned: "Assigned",
  in_progress: "In progress",
  resolved: "Resolved",
  withdrawn: "Withdrawn",
};
export const demo =
  import.meta.env.VITE_CIVICFIX_DEMO === "true" ||
  (import.meta.env.DEV && import.meta.env.VITE_CIVICFIX_DEMO !== "false");
const key = "civicfix.preview.v1";
export const officers = [
  { id: "o1", name: "Aditi Rao", displayName: "Aditi Rao", role: "officer" },
  { id: "o2", name: "Ravi Shah", displayName: "Ravi Shah", role: "officer" },
];
export const personas = [
  { id: "r1", name: "Meera Patel", role: "resident" },
  ...officers,
];
const places = [
  [
    "water_leak",
    "Water pooling beside the bus stop",
    "Palasia Square",
    22.725,
    75.884,
    "in_progress",
  ],
  [
    "streetlight",
    "Streetlight out near the crossing",
    "MG Road",
    22.719,
    75.869,
    "submitted",
  ],
  [
    "garbage",
    "Collection bin overflowing",
    "Chhappan Dukan",
    22.724,
    75.882,
    "assigned",
  ],
  [
    "pothole",
    "Pothole at the market entrance",
    "Rajwada",
    22.718,
    75.855,
    "resolved",
  ],
  [
    "water_leak",
    "Leaking valve outside the park",
    "Nehru Park",
    22.717,
    75.869,
    "submitted",
  ],
  [
    "streetlight",
    "Evening lighting restored",
    "Race Course Road",
    22.733,
    75.879,
    "resolved",
  ],
];
// Additional public examples are spread across cities. Keep the original six IDs
// stable so existing tab-local edits and timelines survive the fixture update.
const cityExamples = [
  ["water_leak", "Water is leaking beside the pedestrian crossing.", "Dadar, Mumbai", 19.018, 72.843, "submitted", "Anaya K."],
  ["streetlight", "The lamps along the footpath go dark after sunset.", "Jayanagar, Bengaluru", 12.93, 77.584, "in_progress", "Kiran R."],
  ["garbage", "A full collection bin is blocking the pavement.", "Lajpat Nagar, New Delhi", 28.568, 77.243, "assigned", "Ishaan S."],
  ["pothole", "A pothole has opened beside the bus stop.", "Salt Lake, Kolkata", 22.588, 88.41, "submitted", "Mitali D."],
  ["water_leak", "A damaged pipe is flooding the cycle lane.", "Banjara Hills, Hyderabad", 17.415, 78.434, "resolved", "Noor A."],
  ["streetlight", "The light at the market entrance is flickering.", "Fancy Bazaar, Guwahati", 26.182, 91.742, "submitted", "Riya B."],
];
const examples = [...places, ...cityExamples];
function seed() {
  return examples.map(([category, description, label, lat, lng, status], i) => {
    const id = "CF-" + (1048 - i),
      owner = i === 1 ? "r1" : "r2",
      createdAt = new Date(Date.now() - (i + 1) * 3600000).toISOString();
    const timeline = Object.keys(statuses)
      .slice(0, Object.keys(statuses).indexOf(status) + 1)
      .map((s, n) => ({
        status: s,
        at: new Date(+new Date(createdAt) + n * 60000).toISOString(),
      }));
    return {
      id,
      publicId: id,
      category,
      description,
      location: { label, point: { lat, lng } },
      status,
      owner,
      version: 1,
      assignee: status === "submitted" ? null : "o1",
      createdAt,
      timeline,
      confirmationCount: 0,
      resolution:
        status === "resolved"
          ? {
              note: "Repair completed and checked on site.",
              resolvedAt: timeline.at(-1).at,
            }
          : null,
    };
  });
}
let records = demo
  ? JSON.parse(sessionStorage.getItem(key) || "null") || seed()
  : [];
if (demo) {
  const known = new Set(records.map(r => r.id));
  records.push(...seed().slice(places.length).filter(r => !known.has(r.id)));
}
let viewer = demo
  ? JSON.parse(sessionStorage.getItem(key + ".user") || "null")
  : null;
let csrf = "";
export function choosePersona(user) {
  viewer = user;
  sessionStorage.setItem(key + ".user", JSON.stringify(user));
}
function persist() {
  sessionStorage.setItem(key, JSON.stringify(records));
}
const fail = (message) => {
  throw new Error(message);
};
const fileData = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
function publicView(r) {
  const example = examples.find((p, i) => r.publicId === "CF-" + (1048 - i));
  const knownLabel = examples.some(p => p[2] === r.location.label);
  return {
    publicId: r.publicId,
    publicDisplayName: r.publicDisplayName || (example && (example[6] || (r.owner === "r1" ? "Meera P." : "Arun M."))) || null,
    description: r.publicSummary || (example && example[1] === r.description
      ? example[1]
      : categories[r.category] + " reported near " + (knownLabel ? r.location.label : "the selected area")),
    category: r.category,
    status: r.status,
    location: {
      label: r.publicLandmark || (knownLabel
        ? r.location.label
        : "Approximate area"),
      point: r.location.point
        ? {
            lat: +r.location.point.lat.toFixed(3),
            lng: +r.location.point.lng.toFixed(3),
          }
        : null,
    },
    createdAt: r.createdAt,
    timeline: r.timeline.map(({ status, kind, at, note }) => ({ status, kind, at, ...(kind === "reopened" && note ? {note:screenedText(note)} : {}) })),
    resolution: r.resolution
      ? {
          note: "Officer recorded a resolution.",
          resolvedAt: r.resolution.resolvedAt,
          hasAfterPhoto: Boolean(r.photos?.after),
        }
      : null,
    confirmationCount: r.confirmationCount,
  };
}
async function preview(path, method, body) {
  const [route, query] = path.split("?"),
    params = new URLSearchParams(query),
    publicRows = records
      .filter((r) => r.status !== "withdrawn")
      .map(publicView);
  if (method === "POST" && ["/auth/register", "/auth/login"].includes(route)) {
    const { localAccount } = await import("./localAccounts");
    const user = await localAccount(route === "/auth/register", body);
    choosePersona(user);
    return { user };
  }
  if (route === "/auth/session") return { user: viewer };
  // The preview answers in the same shapes as the API (see docs/civicfix/CONTRACT.md).
  if (route === "/auth/logout") {
    choosePersona(null);
    return {};
  }
  if (route === "/city-pulse") {
    const monday = new Date();
    monday.setUTCHours(0, 0, 0, 0);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const fixed = records.filter(
      (r) => r.resolution && new Date(r.resolution.resolvedAt) >= monday,
    );
    return {
      pins: publicRows
        .filter((r) => r.location.point)
        .map((r) => ({
          publicId: r.publicId,
          category: r.category,
          status: r.status,
          point: r.location.point,
        })),
      gallery: [],
      metrics: {
        reportedThisWeek: publicRows.filter(
          (r) => new Date(r.createdAt) >= monday,
        ).length,
        fixedThisWeek: fixed.length,
        averageDaysToFix: fixed.length
          ? fixed.reduce(
              (n, r) =>
                n +
                (new Date(r.resolution.resolvedAt) - new Date(r.createdAt)) /
                  86400000,
              0,
            ) / fixed.length
          : null,
      },
    };
  }
  if (route.startsWith("/officer") && viewer?.role !== "officer")
    fail("Officer access required.");
  if (route.startsWith("/me/") && viewer?.role !== "resident")
    fail("Sign in as a resident.");
  if (route === "/officer/officers")
    return { items: officers.map((o) => ({ id: o.id, displayName: o.name })) };
  if (route === "/officer/insights") {
    return previewInsights(records);
  }
  if (route === '/officer/hotspots') return previewHotspots(records);
  if (route === "/me/reports" && method === "POST") {
    const id = "CF-" + crypto.randomUUID().slice(0, 8),
      at = new Date().toISOString();
    const r = {
      id,
      publicId: id,
      owner: viewer.id,
      publicDisplayName: viewer.publicDisplayName || null,
      version: 1,
      status: "submitted",
      createdAt: at,
      timeline: [{ status: "submitted", at }],
      confirmationCount: 0,
    };
    Object.assign(r, await fields(body));
    records.unshift(r);
    try {
      persist();
    } catch (e) {
      records.shift();
      throw new Error("Preview storage is full. Remove the photo and retry.");
    }
    return privateView(r);
  }
  if (["/me/notifications", "/officer/notifications"].includes(route)) {
    const read = JSON.parse(sessionStorage.getItem(key + ".read") || "[]");
    const items = records
      .filter((r) => viewer.role === "officer" ? r.assignee === viewer.id : r.owner === viewer.id)
      .flatMap((r) =>
        r.timeline.map((event, index) => ({
          ...event,
          eventId: r.id + "-" + index,
          reportId: r.id,
          publicId: r.publicId,
        })),
      )
      .filter((e) => viewer.role === "officer" ? e.kind === "reopened" : e.status && e.status !== "submitted" && e.kind !== "reopened")
      .map((e) => ({
        eventId: e.eventId,
        kind: e.kind === "reopened" ? "reopened" : e.status,
        status: e.status,
        at: e.at,
        read: read.includes(e.eventId),
        report: { id: e.reportId, publicId: e.publicId, category: records.find((r) => r.id === e.reportId)?.category },
      }));
    return {
      items,
      page: 1,
      pageSize: 20,
      total: items.length,
      unreadCount: items.filter((e) => !e.read).length,
    };
  }
  if (["/me/notifications/read", "/officer/notifications/read"].includes(route)) {
    const existing = JSON.parse(sessionStorage.getItem(key + ".read") || "[]");
    sessionStorage.setItem(
      key + ".read",
      JSON.stringify([...new Set([...existing, ...body.eventIds])]),
    );
    return {};
  }
  if (route === "/me/reports/nearby") {
    const distance = (p) =>
      Math.hypot(
        (p.lat - Number(params.get("lat"))) * 111000,
        (p.lng - Number(params.get("lng"))) * 103000,
      );
    return {
      items: records
        .filter(
          (r) =>
            r.owner !== viewer.id &&
            r.status !== "withdrawn" &&
            r.status !== "resolved" &&
            r.category === params.get("category") &&
            r.location.point &&
            distance(r.location.point) <= 150,
        )
        .map((r) => ({
          ...publicView(r),
          confirmedByMe: Boolean(r.confirmedBy?.includes(viewer.id)),
        })),
    };
  }
  if (route.startsWith("/me/confirmations/")) {
    const target = records.find((r) => r.publicId === route.split("/").pop());
    if (
      !target ||
      target.owner === viewer.id ||
      ["resolved", "withdrawn"].includes(target.status)
    )
      fail("Confirmation unavailable.");
    target.confirmedBy = [
      ...new Set([...(target.confirmedBy || []), viewer.id]),
    ];
    target.confirmationCount = target.confirmedBy.length;
    persist();
    return {};
  }
  const own = route.startsWith("/me/"),
    pub = route.startsWith("/reports");
  const rows = pub
    ? publicRows
    : own
      ? records.filter((r) => r.owner === viewer.id)
      : records;
  if (["/reports", "/officer/reports", "/me/reports"].includes(route)) {
    let filtered = rows.filter(
      (r) =>
        (!params.get("category") || params.get("category") === r.category) &&
        (!params.get("status") || params.get("status") === r.status) &&
        (!params.get("q") ||
          [r.description, r.location.label, r.publicId]
            .join(" ")
            .toLowerCase()
            .includes(params.get("q").toLowerCase())),
    );
    if (route === '/officer/reports') {
      if (!params.get('status')) filtered=filtered.filter(r=>!['resolved','withdrawn'].includes(r.status));
      const sort=params.get('sort') || 'priority';
      filtered.sort((a,b)=>sort==='priority' ? (previewTriage(b).priority||0)-(previewTriage(a).priority||0) || new Date(a.createdAt)-new Date(b.createdAt) : sort==='oldest' ? new Date(a.createdAt)-new Date(b.createdAt) : new Date(b.createdAt)-new Date(a.createdAt));
    }
    const page = Number(params.get("page") || 1);
    const requestedSize = Number(params.get("pageSize") || 20);
    const pageSize = Number.isInteger(requestedSize) && requestedSize > 0 ? Math.min(requestedSize, 50) : 20;
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize).map(r=>pub ? r : privateView(r,route.startsWith("/officer"))),
      total: filtered.length,
      page,
      pageSize,
    };
  }
  const [, tail] = route.split("/reports/"),
    [id, action] = tail?.split("/") || [];
  const r = rows.find((r) => (r.id || r.publicId) === id);
  if (!r) fail("Report unavailable.");
  if (method === "GET") return pub ? r : privateView(r, route.startsWith("/officer"));
  if (pub) fail("Read only.");
  const previous = structuredClone(r);
  if (
    Number(body instanceof FormData ? body.get("version") : body.version) !==
    r.version
  )
    fail("This report has changed. Refresh and try again.");
  if (own && r.status === "submitted" && method === "PATCH")
    Object.assign(r, await fields(body));
  else if (own && action === 'reopen') {
    if (!privateView(r).allowedActions.includes('reopen')) fail('The reopen window is closed.');
    if (typeof body.reason !== 'string' || body.reason.trim().length < 10 || body.reason.trim().length > 2000) fail('Enter a reason between 10 and 2000 characters.');
    r.status='assigned'; r.resolution=null; r.reopenCount=(r.reopenCount || 0)+1;
    if (r.photos) delete r.photos.after;
    r.timeline.push({kind:'reopened',status:'assigned',at:new Date().toISOString(),note:body.reason.trim()});
  } else {
    const next = {
      withdraw: "withdrawn",
      assign: "assigned",
      start: "in_progress",
      resolve: "resolved",
    }[action];
    const required = {
      withdraw: "submitted",
      assign: "submitted",
      start: "assigned",
      resolve: "in_progress",
    }[action];
    if (action !== "notes" && (!required || r.status !== required))
      fail("Action unavailable.");
    if (!own && r.assignee && r.assignee !== viewer.id)
      fail("Only the assigned officer may update this report.");
    if (action === "assign") r.assignee = body.assigneeId;
    const at = new Date().toISOString(),
      note = body instanceof FormData ? body.get("note") : body.note;
    if (action === "resolve") {
      if (!note?.trim()) fail("Enter a resolution note.");
      r.resolution = { note, resolvedAt: at };
      if (body.get("photo")?.size)
        r.photos = { ...r.photos, after: await fileData(body.get("photo")) };
    }
    if (next) r.status = next;
    r.timeline.push({ status: next, kind: next ? "status" : "note", at, note });
  }
  r.version++;
  try {
    persist();
  } catch {
    Object.assign(r, previous);
    fail("Preview storage is full. Retry without a photo.");
  }
  return privateView(r, route.startsWith("/officer"));
}
// Owner and officer DTO shape: allowedActions, landmark, assignee object.
function privateView(r, officer = false) {
  const assigned = r.assignee ? officers.find((o) => o.id === r.assignee) : null;
  const mine = officer ? r.assignee === viewer?.id : r.owner === viewer?.id;
  const open = r.status === "submitted" && !r.assignee;
  const allowedActions = officer
    ? [
        open && "assign",
        r.status === "assigned" && mine && "start",
        (open || (mine && r.status !== "withdrawn")) && "note",
        r.status === "in_progress" && mine && "resolve",
      ].filter(Boolean)
    : r.status === "submitted" ? ["edit", "withdraw"] : r.status === "resolved" && r.assignee && Date.now()-new Date(r.resolution?.resolvedAt) <= 7*86400000 ? ["reopen"] : [];
  return {
    ...r,
    location: { ...r.location, landmark: r.location.label },
    assignee: assigned ? { id: assigned.id, displayName: assigned.name } : null,
    allowedActions,
    triage: officer ? previewTriage(r) : undefined,
    resolution: r.resolution ? {...r.resolution, hasAfterPhoto:Boolean(r.photos?.after)} : null,
    reopenCount:r.reopenCount || 0,
  };
}
async function fields(form) {
  const point = form.get("lat")
    ? { lat: Number(form.get("lat")), lng: Number(form.get("lng")) }
    : null;
  const landmark = (form.get("landmark") || "").trim();
  const result = {
    category: form.get("category"),
    description: form.get("description"),
    location: {
      label: landmark,
      indicator: point || landmark ? "approximate" : "unknown",
      point,
    },
  };
  const privateName = viewer?.publicDisplayName ? "" : viewer?.name;
  result.publicSummary = screenedText(result.description, privateName);
  result.publicLandmark = screenedText(result.location?.label, privateName);
  if (form.get("photo")?.size)
    result.photos = { original: await fileData(form.get("photo")) };
  return result;
}
const codeText = {
  REQUIRED: "is required",
  TOO_SHORT: "is too short",
  TOO_LONG: "is too long",
  INVALID: "is not valid",
  INVALID_CHOICE: "is not an allowed choice",
  INVALID_EMAIL: "must be a valid email address",
  TAKEN: "is already in use",
  NOT_ALLOWED: "is not allowed",
  INVALID_PHOTO: "must be a JPEG or PNG photo",
  PHOTO_TOO_LARGE: "is larger than 5 MB",
  PHOTO_TOO_MANY_PIXELS: "has too many pixels",
  OUT_OF_RANGE: "is out of range",
};
const fieldNames = {
  displayName: "Name",
  email: "Email",
  password: "Password",
  phone: "Phone",
  description: "Description",
  category: "Category",
  landmark: "Landmark",
  area: "Area",
  lat: "Location",
  lng: "Location",
  note: "Note",
  reason: "Reopen reason",
  photo: "Photo",
  assigneeId: "Officer",
  version: "Version",
};
// Turns an ApiError into display text, appending any stable field codes.
export function errorText(error) {
  const fields = Object.entries(error?.fields || {}).map(
    ([name, code]) => (fieldNames[name] || name) + " " + (codeText[code] || code.toLowerCase()) + ".",
  );
  return [error?.message || "Request failed. Please retry.", ...fields].join(" ");
}
// Public photos are URL strings; owner and officer DTOs wrap them as {url, publishable}.
export const photoUrl = (photo) => (typeof photo === "string" ? photo : photo?.url) || null;
export async function api(path, method = "GET", body) {
  if (demo) return preview(path, method, body);
  const multipart = body instanceof FormData;
  const response = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers: {
      ...(!multipart && body ? { "Content-Type": "application/json" } : {}),
      ...(method !== "GET" && csrf ? { "X-CSRF-Token": csrf } : {}),
    },
    body: body ? (multipart ? body : JSON.stringify(body)) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(
      new Error(data.error?.message || "Request failed (" + response.status + "). Please retry."),
      { status: response.status, code: data.error?.code, fields: data.error?.fields },
    );
  }
  if (path === "/auth/logout") csrf = "";
  else if ("csrfToken" in data) csrf = data.csrfToken || "";
  return data;
}
