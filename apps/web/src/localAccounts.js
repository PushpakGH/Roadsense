import { screenedText } from "./publicText.js";
// Development fixture accounts only. Production authentication uses the API.
// IndexedDB's unique email key keeps simultaneous registrations atomic.
async function openAccounts() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("civicfix-local-accounts", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("residents", { keyPath: "email" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Local account storage is unavailable."));
  });
}

async function accountRecord(mode, action) {
  const db = await openAccounts();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("residents", mode);
      const request = action(tx.objectStore("residents"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(new Error(tx.error?.name === "ConstraintError"
        ? "An account already uses that email. Please sign in."
        : "The local account could not be saved or opened."));
    });
  } finally {
    db.close();
  }
}

async function verifier(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" }, key, 256);
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function localAccount(register, body) {
  const email = body.email.trim().toLowerCase();
  const name = body.name?.trim();
  if (register && (!name || name.length < 2 || name.length > 80 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !body.password ||
      body.password.length < 8 || body.password.length > 128)) {
    throw new Error("Enter a name, valid email and a password of 8–128 characters.");
  }
  let record;
  if (register) {
    if (body.publishName && !screenedText(name)) {
      throw new Error("Choose a public name without contact details.");
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    record = { id: crypto.randomUUID(), email, name, publicDisplayName: body.publishName ? name : null,
      salt, verifier: await verifier(body.password, salt) };
    await accountRecord("readwrite", store => store.add(record));
  } else {
    record = await accountRecord("readonly", store => store.get(email));
    if (!record || await verifier(body.password, record.salt) !== record.verifier) {
      throw new Error("The email or password is incorrect.");
    }
  }
  return { id: record.id, name: record.name, displayName: record.name, role: "resident", publicDisplayName: record.publicDisplayName };
}
