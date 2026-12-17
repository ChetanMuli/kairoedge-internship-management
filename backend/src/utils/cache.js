const store = new Map();
const inFlight = new Map();

function getCache(key) {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

function setCache(key, value, ttlMs = 30000) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

function delCache(key) {
  store.delete(key);
}

async function getOrSetCache(key, ttlMs, loader) {
  const hit = getCache(key);
  if (hit !== null) return hit;

  if (inFlight.has(key)) {
    return inFlight.get(key);
  }

  const p = (async () => {
    try {
      const val = await loader();
      setCache(key, val, ttlMs);
      return val;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, p);
  return p;
}

module.exports = { getCache, setCache, delCache, getOrSetCache };
