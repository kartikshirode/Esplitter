const store = new Map();
const TTL_MS = 10 * 60 * 1000;

function key(userId, clientId) {
  return `${userId}:${clientId}`;
}

function get(userId, clientId) {
  const entry = store.get(key(userId, clientId));
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    store.delete(key(userId, clientId));
    return null;
  }
  return entry.value;
}

function set(userId, clientId, value) {
  store.set(key(userId, clientId), { value, expires: Date.now() + TTL_MS });
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of store) if (now > v.expires) store.delete(k);
}, 60 * 1000).unref();

module.exports = { get, set };
