export const PHOTO_MAX_BYTES = 4 * 1024 * 1024;
import { categories, statuses, officers } from "./constants.js";
export { categories, statuses, officers };
export async function choosePersona(user) {
  const preview = await import("./preview.js");
  preview.choosePersona(user);
}
export const demo =
  import.meta.env?.VITE_CIVICFIX_DEMO === "true" ||
  (import.meta.env?.DEV && import.meta.env?.VITE_CIVICFIX_DEMO !== "false");
let csrf = "";
const codeText = {
  REQUIRED: "is required",
  INCORRECT: "is incorrect",
  SAME_PASSWORD: "must differ from your current password",
  TOO_SHORT: "is too short",
  TOO_LONG: "is too long",
  INVALID: "is not valid",
  INVALID_CHOICE: "is not an allowed choice",
  INVALID_EMAIL: "must be a valid email address",
  TAKEN: "is already in use",
  NOT_ALLOWED: "is not allowed",
  INVALID_PHOTO: "must be a JPEG or PNG photo",
  PHOTO_TOO_LARGE: "is larger than 4 MB",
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
    ([name, code]) =>
      (fieldNames[name] || name) +
      " " +
      (codeText[code] || code.toLowerCase()) +
      ".",
  );
  return [error?.message || "Request failed. Please retry.", ...fields].join(
    " ",
  );
}
// Public photos are URL strings; owner and officer DTOs wrap them as {url, publishable}.
export const photoUrl = (photo) =>
  (typeof photo === "string" ? photo : photo?.url) || null;
const listeners = new Set();
export const subscribeApi = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const notify = (event) => {
  for (const listener of listeners) listener(event);
};
export async function api(path, method = "GET", body, options = {}) {
  if (demo) {
    const { preview } = await import("./preview.js");
    const data = await preview(path, method, body);
    if (method !== "GET" || path === "/auth/session")
      notify({ path, data, status: 200 });
    return data;
  }
  const multipart = body instanceof FormData;
  const response = await fetch("/api" + path, {
    method,
    signal: options.signal,
    cache: "no-store",
    credentials: "same-origin",
    headers: {
      ...(!multipart && body ? { "Content-Type": "application/json" } : {}),
      ...(method !== "GET" && csrf ? { "X-CSRF-Token": csrf } : {}),
    },
    body: body ? (multipart ? body : JSON.stringify(body)) : undefined,
  });
  let data = {};
  if (response.status !== 204) {
    try {
      data = await response.json();
    } catch (error) {
      if (options.signal?.aborted) throw error;
      if (response.ok)
        throw Object.assign(
          new Error(
            "The server returned an unreadable response. Please retry.",
          ),
          { status: 502 },
        );
    }
  }
  options.signal?.throwIfAborted();
  if (!response.ok) {
    if (response.status === 401) {
      csrf = "";
      notify({ path, status: 401 });
    }
    throw Object.assign(
      new Error(
        data.error?.message ||
          "Request failed (" + response.status + "). Please retry.",
      ),
      {
        status: response.status,
        code: data.error?.code,
        fields: data.error?.fields,
      },
    );
  }
  if (["/auth/logout","/auth/logout-all","/auth/password/reset"].includes(path)) csrf = "";
  else if ("csrfToken" in data) csrf = data.csrfToken || "";
  if (method !== "GET" || path === "/auth/session")
    notify({ path, data, status: response.status });
  return data;
}
