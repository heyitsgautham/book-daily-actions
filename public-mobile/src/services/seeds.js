// Seed loader. Pulls prebuilt {chunks, embeddings} JSON shipped under
// assets/seeds/ and decodes the base64 Float32 blob into per-chunk
// Float32Array vectors ready for vectorStore.putChunks.
//
// Format spec: docs/research/SEED_PIPELINE.md.

const MANIFEST_URL = 'assets/seeds/manifest.json';

let manifestPromise = null;

export async function listSeeds() {
  if (!manifestPromise) {
    manifestPromise = fetch(MANIFEST_URL)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`manifest ${r.status}`))))
      .catch((e) => {
        manifestPromise = null;
        throw e;
      });
  }
  return manifestPromise;
}

function base64ToFloat32Vectors(b64, dim) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  // Float32Array view requires a 4-byte-aligned offset. atob → fresh Uint8Array
  // is always offset 0, so this is fine.
  const all = new Float32Array(bytes.buffer);
  const n = all.length / dim;
  if (!Number.isInteger(n))
    throw new Error(`bad embedding blob: ${all.length} not divisible by dim ${dim}`);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    // slice() gives an independent Float32Array (own buffer), so the big
    // backing buffer can be GC'd once we've split it.
    out[i] = all.slice(i * dim, (i + 1) * dim);
  }
  return out;
}

export async function loadSeed(seedPath, dim) {
  const res = await fetch(seedPath);
  if (!res.ok) throw new Error(`seed ${res.status} for ${seedPath}`);
  const json = await res.json();
  const vectors = base64ToFloat32Vectors(json.embeddings, dim || json.dim);
  if (vectors.length !== json.chunks.length) {
    throw new Error(`seed chunk/embedding mismatch: ${json.chunks.length} vs ${vectors.length}`);
  }
  return { ...json, vectors };
}
