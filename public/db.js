const db = new Dexie('esplitter');
db.version(1).stores({
  groups: 'id, name, inviteCode',
  transactions: 'id, clientId, groupId, payerId, updatedAt, syncStatus',
  queue: '++id, clientId, createdAt',
  meta: 'key',
});

async function metaGet(key) {
  const row = await db.meta.get(key);
  return row?.value;
}
async function metaSet(key, value) {
  await db.meta.put({ key, value });
}
