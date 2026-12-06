// Minimal promise wrapper over one IndexedDB object store (sounds, vault handle).
export function kv(dbName, storeName = "s") {
  let db;
  const open = () => (db ??= new Promise((res, rej) => {
    const r = indexedDB.open(dbName, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(storeName);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, run) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(storeName, mode), q = run(t.objectStore(storeName));
      t.oncomplete = () => res(q.result);
      t.onerror = t.onabort = () => rej(t.error);
    });
  };
  return { get: k => tx("readonly", s => s.get(k)), set: (k, v) => tx("readwrite", s => s.put(v, k)), del: k => tx("readwrite", s => s.delete(k)) };
}
