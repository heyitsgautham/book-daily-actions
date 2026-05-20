# Seed pipeline — research + spec

## Problem

Today: add-a-book on mobile = pick PDF → pdf.js extract → chunker → Gemini embed batch (~300 calls per book) → IndexedDB. Costs the user a Gemini key call **per chunk per book** at install time, plus 10–60s of wait. Doesn't scale to a curated 25-book starter library — every new install would re-embed the same text.

We want a one-time **host-side build** that produces per-book JSON containing chunks + embeddings, shipped in the APK. Mobile loads the seed and writes it into the same IndexedDB schema the existing add-flow uses, **no Gemini call**.

## Prior art (2026)

| Approach | Where used | Fit for us |
|---|---|---|
| **Ship raw fp32 embeddings (JSON / binary)** | LangChain `JSONLoader`, LlamaIndex `SimpleVectorStore` persist | ✅ Simple. ~4.5MB for 5 books. |
| **Ship int8/binary quantized + rerank fp32** | Vespa, pgvector `halfvec` / `bit`, Cohere `embed-v3` binary | Future when we hit 25+ books and total > 20MB. ~4–32× reduction with 5–10% recall loss, mitigated by fp32 rerank top-K. |
| **sqlite-vec WASM** | Browser RAG demos (Alex Garcia, 2024+) | Overkill at our scale. Adds 600KB WASM, IndexedDB-shim layer. Reconsider at 100+ books. |
| **EmbeddingGemma 308M on-device (ONNX)** | Pieces, Obsidian Smart Connections (2025+) | Removes Gemini dependency entirely but adds ~150MB model file. Out of scope for this iteration; we're keeping BYOK Gemini for online queries (HyDE + generation) and only offloading the *seed embedding* cost. |
| **ObjectBox on-device vector DB** | Android-native RAG apps | Native plugin, not a fit for Capacitor WebView path. |

Decision: **fp32 JSON, base64-encoded `Float32Array` blob**, with a small `manifest.json` for the picker UI. Cheapest path that fits the current IndexedDB schema with zero new deps. Quantization deferred to task #56 (25+ books).

## Format

`public-mobile/assets/seeds/manifest.json`
```json
{
  "schemaVersion": 1,
  "model": "gemini-embedding-001",
  "dim": 768,
  "builtAt": "2026-05-20T...",
  "books": [
    {
      "slug": "atomic-habits",
      "title": "Atomic Habits",
      "author": "James Clear",
      "pages": 320,
      "chunkCount": 287,
      "coverPath": "assets/covers/atomic-habits.jpg",
      "seedPath": "assets/seeds/atomic-habits.json",
      "sizeBytes": 1023456
    }
  ]
}
```

`public-mobile/assets/seeds/<slug>.json`
```json
{
  "schemaVersion": 1,
  "slug": "atomic-habits",
  "title": "Atomic Habits",
  "author": "James Clear",
  "pages": 320,
  "coverPath": "assets/covers/atomic-habits.jpg",
  "model": "gemini-embedding-001",
  "dim": 768,
  "builtAt": "2026-05-20T...",
  "chunks": [
    { "idx": 0, "page": 1, "text": "..." },
    ...
  ],
  "embeddings": "BASE64(Float32 concat: chunkCount × dim × 4 bytes)"
}
```

Why base64-of-typed-array, not array-of-arrays:
- 768 × N floats as JSON `[0.123, ...]` is ~10× larger than the binary form (each float = ~10 chars) and parses slow.
- Base64 over `Float32Array.buffer` is ~1.33× the raw byte size and decodes in one `atob` + `Uint8Array` + `Float32Array` view.

## Host script (Node)

`scripts/build-seeds.mjs`:
1. Read book list from `scripts/seeds.config.json` (slug → pdfPath, title, author, coverPath).
2. For each entry:
   - Parse PDF via `pdfjs-dist` legacy build (Node-safe). Emit per-page `{ page, text }`.
   - Chunk with the **same chunker** the mobile add-flow uses (`public-mobile/src/services/chunker.js`), `size=800, overlap=200`, drop <60-char fragments.
   - Embed with Gemini `gemini-embedding-001:batchEmbedContents`, batch size 50, `outputDimensionality=768`, `taskType=RETRIEVAL_DOCUMENT`.
   - Concat embeddings into one `Float32Array` → base64.
   - Write `public-mobile/assets/seeds/<slug>.json` and update `manifest.json`.
3. Idempotent: if `<slug>.json` exists and PDF mtime + chunker version match, skip (unless `--force`).

Env: `GEMINI_API_KEY` (or `.env.local`, gitignored). Never committed.

Run: `node scripts/build-seeds.mjs` (all) or `node scripts/build-seeds.mjs atomic-habits` (one).

## Mobile loader

`public-mobile/src/services/seeds.js`:
- `listSeeds()` → fetch `assets/seeds/manifest.json`.
- `loadSeed(slug)` → fetch `<seedPath>`, decode base64 → split into N `Float32Array`s.
- `addSeedBook(slug, onProgress)` (in `state/store.js`):
  - Skip if a book with same `slug` (or normalised title) already indexed.
  - Call `putChunks(bookId, chunks, embeddings)` — exact same schema as the add-PDF flow.
  - Append to `books[]` with `indexed: true`, `seed: true`, `coverUrl: coverPath`.
  - Emit. No Gemini call.

## Sizes (verified by counting chunks × dim × 4)

| Book | Chunks (est.) | Embedding bytes | + base64 JSON | + text |
|---|---|---|---|---|
| Atomic Habits | ~290 | 890KB | 1.18MB | 1.5MB |
| Deep Work | ~220 | 675KB | 900KB | 1.15MB |
| HtWF&IP | ~280 | 860KB | 1.14MB | 1.45MB |
| 48 Laws | ~700 | 2.15MB | 2.86MB | 3.7MB |
| Art of War | ~80 | 245KB | 325KB | 415KB |
| **Total** | **~1570** | **~4.8MB** | **~6.4MB** | **~8.2MB** |

Real numbers may vary ±30%. APK fits comfortably under Play Store's 150MB AAB limit.

## What we will NOT do

- No quantization yet. Defer to #56 with 25+ books and measured size.
- No HNSW / ANN index. Brute-force cosine over <2k chunks is <5ms in JS.
- No background fetch from CDN. Bundle in APK so picker is instant + offline.
- No on-device embedding model. Gemini key is still required for query-time HyDE + generation; sidestepping the *seed* cost is the whole win.

## Acceptance

- `node scripts/build-seeds.mjs` produces 5 `<slug>.json` + `manifest.json`.
- Mobile `addSeedBook('atomic-habits')` writes ~290 chunks to IndexedDB in <500ms with no network.
- `generateTodayPlan()` works against a seed-only library, same shape of output.
- Seeds + manifest committed; APK rebuilds without re-embedding.
