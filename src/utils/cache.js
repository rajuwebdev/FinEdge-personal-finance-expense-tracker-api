/**
 * A very small in-memory cache with a time-to-live (TTL).
 *
 * Entries expire lazily: they are removed when someone tries to read them
 * after the expiry time. This is enough for the summary endpoint and avoids
 * adding a dependency such as Redis for this learning project.
 *
 * The cache is per-process. If the server restarts, the cache is empty.
 */
const store = new Map();

const get = (key) => {
  const entry = store.get(key);

  if (!entry) {
    return undefined;
  }

  if (Date.now() >= entry.expiresAt) {
    store.delete(key);
    return undefined;
  }

  return entry.value;
};

const set = (key, value, ttlMs) => {
  if (ttlMs <= 0) {
    return;
  }

  store.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
};

const deleteKey = (key) => {
  store.delete(key);
};

// Invalidate every summary cache entry belonging to one user.
const deleteByPrefix = (prefix) => {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
};

const clear = () => {
  store.clear();
};

const size = () => store.size;

module.exports = {
  get,
  set,
  delete: deleteKey,
  deleteByPrefix,
  clear,
  size,
};
