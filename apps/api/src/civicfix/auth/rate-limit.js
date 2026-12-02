// In-memory fixed-window limiter with a key cap. Per-process only: a multi-instance host needs a shared store.
export function createRateLimiter({ limit, windowMs, maxKeys = 10000 }) {
  const store = new Map(); // key -> {count, resetAt}

  function entry(key, nowMs) {
    const current = store.get(key);
    if (current && current.resetAt > nowMs) return current;
    store.delete(key);
    return null;
  }

  function prune(nowMs) {
    for (const [key, value] of store) if (value.resetAt <= nowMs) store.delete(key);
    while (store.size > maxKeys) store.delete(store.keys().next().value);
  }

  return {
    /** True when the key has reached the limit in the current window. */
    blocked(key, nowMs) {
      const current = entry(key, nowMs);
      return Boolean(current && current.count >= limit);
    },
    /** Record one attempt for the key. */
    hit(key, nowMs) {
      const current = entry(key, nowMs) || { count: 0, resetAt: nowMs + windowMs };
      current.count += 1;
      store.set(key, current);
      if (store.size > maxKeys) prune(nowMs);
    },
    reset(key) { store.delete(key); }
  };
}
