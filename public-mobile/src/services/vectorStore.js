// IndexedDB vector store. Cosine similarity computed in JS.
// Schema documented in docs/ARCHITECTURE.md.

const DB_NAME = 'dailypage';
const DB_VER = 1;
const STORE = 'chunks';

let dbPromise = null;
function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        store.createIndex('bookId', 'bookId', { unique: false });
        store.createIndex('by_book_idx', ['bookId', 'idx'], { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(mode) {
  return openDb().then((db) => db.transaction(STORE, mode).objectStore(STORE));
}

export async function putChunks(bookId, chunks, embeddings) {
  const store = await tx('readwrite');
  return new Promise((resolve, reject) => {
    let pending = chunks.length;
    if (!pending) return resolve();
    for (let i = 0; i < chunks.length; i++) {
      const rec = {
        bookId,
        idx: chunks[i].idx,
        page: chunks[i].page,
        text: chunks[i].text,
        embedding: embeddings[i], // Float32Array
      };
      const r = store.add(rec);
      r.onsuccess = () => {
        if (--pending === 0) resolve();
      };
      r.onerror = () => reject(r.error);
    }
  });
}

export async function deleteByBook(bookId) {
  const store = await tx('readwrite');
  const idx = store.index('bookId');
  return new Promise((resolve, reject) => {
    const req = idx.openCursor(IDBKeyRange.only(bookId));
    req.onsuccess = () => {
      const cur = req.result;
      if (cur) {
        cur.delete();
        cur.continue();
      } else resolve();
    };
    req.onerror = () => reject(req.error);
  });
}

export async function countByBook(bookId) {
  const store = await tx('readonly');
  const idx = store.index('bookId');
  return new Promise((resolve, reject) => {
    const r = idx.count(IDBKeyRange.only(bookId));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function getAllChunks(scopeBookIds = null) {
  const store = await tx('readonly');
  return new Promise((resolve, reject) => {
    const r = store.getAll();
    r.onsuccess = () => {
      const all = r.result || [];
      resolve(scopeBookIds ? all.filter((c) => scopeBookIds.includes(c.bookId)) : all);
    };
    r.onerror = () => reject(r.error);
  });
}

function cosine(a, b) {
  let dot = 0,
    na = 0,
    nb = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i],
      y = b[i];
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export async function cosineTopK(queryVec, k = 12, scopeBookIds = null) {
  const all = await getAllChunks(scopeBookIds);
  const scored = all.map((c) => ({ ...c, score: cosine(queryVec, c.embedding) }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k);
}
