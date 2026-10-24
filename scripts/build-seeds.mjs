#!/usr/bin/env node
// Host-side seed builder. Reads PDFs listed in seeds.config.json, chunks them
// with the same algorithm the mobile add-flow uses, calls Gemini to embed,
// writes per-book JSON + a manifest into public-mobile/assets/seeds/.
//
// Usage:
//   GEMINI_API_KEY=... node scripts/build-seeds.mjs            # all
//   GEMINI_API_KEY=... node scripts/build-seeds.mjs atomic-habits deep-work
//   GEMINI_API_KEY=... node scripts/build-seeds.mjs --force    # rebuild all
//
// Outputs schemaVersion 1 (see docs/research/SEED_PIPELINE.md).

import { readFile, writeFile, stat, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Buffer } from 'node:buffer';

import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { chunkPages } from '../public-mobile/src/services/chunker.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, '..');
const SEED_DIR = join(REPO, 'public-mobile/assets/seeds');
const CONFIG = join(__dirname, 'seeds.config.json');

const SCHEMA_VERSION = 1;
const EMBED_MODEL = 'gemini-embedding-001';
const EMBED_DIM = 768;
const BATCH = 50;
const BASE = process.env.GEMINI_BASE || 'https://generativelanguage.googleapis.com/v1beta';

// ---- pdf extraction (Node) ------------------------------------------------
// Mirrors public-mobile/src/services/pdf.js: per-page text with Y-coord line breaks.
async function readPdfPages(pdfPath) {
  const data = new Uint8Array(await readFile(pdfPath));
  const pdf = await pdfjs.getDocument({ data, disableWorker: true, isEvalSupported: false })
    .promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let pageText = '';
    let lastY = null;
    for (const item of content.items) {
      if (!item.str) continue;
      const y = item.transform ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) pageText += '\n';
      else if (pageText && !/\s$/.test(pageText)) pageText += ' ';
      pageText += item.str;
      lastY = y;
    }
    pages.push({ page: i, text: pageText });
  }
  return { pages, numpages: pdf.numPages };
}

// ---- gemini embed batch ---------------------------------------------------
async function embedBatch(texts, key) {
  const out = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const slice = texts.slice(i, i + BATCH);
    const body = {
      requests: slice.map((t) => ({
        model: `models/${EMBED_MODEL}`,
        content: { parts: [{ text: t }] },
        taskType: 'RETRIEVAL_DOCUMENT',
        outputDimensionality: EMBED_DIM,
      })),
    };
    const res = await fetch(
      `${BASE}/models/${EMBED_MODEL}:batchEmbedContents?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Gemini ${res.status}: ${txt.slice(0, 400)}`);
    }
    const json = await res.json();
    for (const e of json.embeddings || []) out.push(e.values || e);
    process.stdout.write(`    embed ${Math.min(i + BATCH, texts.length)}/${texts.length}\r`);
  }
  process.stdout.write('\n');
  return out;
}

// ---- seed json writer -----------------------------------------------------
function packEmbeddings(vectors) {
  const total = vectors.length * EMBED_DIM;
  const buf = new Float32Array(total);
  for (let i = 0; i < vectors.length; i++) {
    const v = vectors[i];
    if (v.length !== EMBED_DIM) throw new Error(`bad dim ${v.length} != ${EMBED_DIM}`);
    buf.set(v, i * EMBED_DIM);
  }
  return Buffer.from(buf.buffer).toString('base64');
}

async function buildOne(entry, key, opts) {
  const pdfPath = resolve(REPO, entry.pdf);
  if (!existsSync(pdfPath)) throw new Error(`PDF not found: ${pdfPath}`);

  const seedPath = join(SEED_DIR, `${entry.slug}.json`);
  if (!opts.force && existsSync(seedPath)) {
    const seedStat = await stat(seedPath);
    const pdfStat = await stat(pdfPath);
    if (seedStat.mtimeMs > pdfStat.mtimeMs) {
      const existing = JSON.parse(await readFile(seedPath, 'utf8'));
      if (
        existing.schemaVersion === SCHEMA_VERSION &&
        existing.model === EMBED_MODEL &&
        existing.dim === EMBED_DIM
      ) {
        console.log(`  skip ${entry.slug} (up-to-date)`);
        return existing;
      }
    }
  }

  console.log(`  read  ${entry.slug}  ←  ${entry.pdf}`);
  const { pages, numpages } = await readPdfPages(pdfPath);
  console.log(`  chunk ${entry.slug}  (${numpages} pages)`);
  const chunks = chunkPages(pages, { size: 800, overlap: 200 });
  if (!chunks.length) throw new Error(`empty chunks for ${entry.slug}`);
  console.log(`  embed ${entry.slug}  (${chunks.length} chunks × ${EMBED_DIM} dim)`);

  const vectors = await embedBatch(
    chunks.map((c) => c.text),
    key,
  );

  const seed = {
    schemaVersion: SCHEMA_VERSION,
    slug: entry.slug,
    title: entry.title,
    author: entry.author,
    pages: numpages,
    coverPath: entry.coverPath,
    model: EMBED_MODEL,
    dim: EMBED_DIM,
    builtAt: new Date().toISOString(),
    chunks: chunks.map((c) => ({ idx: c.idx, page: c.page, text: c.text })),
    embeddings: packEmbeddings(vectors),
  };
  await writeFile(seedPath, JSON.stringify(seed));
  const size = (await stat(seedPath)).size;
  console.log(`  write ${entry.slug}  (${(size / 1024).toFixed(0)} KB)`);
  return seed;
}

async function writeManifest(seeds) {
  const manifest = {
    schemaVersion: SCHEMA_VERSION,
    model: EMBED_MODEL,
    dim: EMBED_DIM,
    builtAt: new Date().toISOString(),
    books: await Promise.all(
      seeds.map(async (s) => {
        const seedPath = join(SEED_DIR, `${s.slug}.json`);
        const size = (await stat(seedPath)).size;
        return {
          slug: s.slug,
          title: s.title,
          author: s.author,
          pages: s.pages,
          chunkCount: s.chunks.length,
          coverPath: s.coverPath,
          seedPath: `assets/seeds/${s.slug}.json`,
          sizeBytes: size,
        };
      }),
    ),
  };
  await writeFile(join(SEED_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(
    `\nmanifest: ${manifest.books.length} books, total ${(manifest.books.reduce((a, b) => a + b.sizeBytes, 0) / 1024 / 1024).toFixed(2)} MB`,
  );
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const slugs = args.filter((a) => !a.startsWith('--'));

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.error('error: GEMINI_API_KEY env required');
    process.exit(1);
  }
  await mkdir(SEED_DIR, { recursive: true });
  const cfg = JSON.parse(await readFile(CONFIG, 'utf8'));
  const entries = slugs.length ? cfg.books.filter((b) => slugs.includes(b.slug)) : cfg.books;
  if (!entries.length) {
    console.error(`error: no matching books for ${slugs.join(', ')}`);
    process.exit(1);
  }

  console.log(`building ${entries.length} seed(s) [${force ? 'force' : 'idempotent'}]`);
  const seeds = [];
  for (const e of entries) {
    console.log(`\n[${e.slug}]`);
    seeds.push(await buildOne(e, key, { force }));
  }

  // Manifest covers ALL books in config, not just this run, so a partial run
  // doesn't drop other entries.
  const all = [];
  for (const e of cfg.books) {
    const p = join(SEED_DIR, `${e.slug}.json`);
    if (existsSync(p)) all.push(JSON.parse(await readFile(p, 'utf8')));
  }
  await writeManifest(all);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
