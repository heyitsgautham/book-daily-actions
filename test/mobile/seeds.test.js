import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const DIM = 4;

function encodeVectors(vectors) {
  const flat = new Float32Array(vectors.flat());
  return Buffer.from(flat.buffer).toString('base64');
}

function jsonResponse(body, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}

let seeds;
beforeEach(async () => {
  vi.resetModules();
  seeds = await import('../../public-mobile/src/services/seeds.js');
});
afterEach(() => vi.unstubAllGlobals());

describe('loadSeed', () => {
  it('decodes the base64 blob into one Float32Array per chunk', async () => {
    const vectors = [
      [0.5, -1, 2, 0],
      [1, 1, 1, 1],
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          title: 'Sample',
          dim: DIM,
          chunks: [{ text: 'a' }, { text: 'b' }],
          embeddings: encodeVectors(vectors),
        }),
      ),
    );
    const seed = await seeds.loadSeed('assets/seeds/sample.json', DIM);
    expect(seed.title).toBe('Sample');
    expect(seed.vectors).toHaveLength(2);
    expect(Array.from(seed.vectors[0])).toEqual([0.5, -1, 2, 0]);
    expect(seed.vectors[1]).toBeInstanceOf(Float32Array);
  });

  it('rejects a blob whose length is not a multiple of the dimension', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({ chunks: [{}], embeddings: encodeVectors([[1, 2, 3, 4, 5]]) }),
      ),
    );
    await expect(seeds.loadSeed('x.json', DIM)).rejects.toThrow(/not divisible by dim 4/);
  });

  it('rejects a seed with more chunks than vectors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({ chunks: [{}, {}], embeddings: encodeVectors([[1, 2, 3, 4]]) }),
      ),
    );
    await expect(seeds.loadSeed('x.json', DIM)).rejects.toThrow(
      /chunk\/embedding mismatch: 2 vs 1/,
    );
  });

  it('reports the HTTP status of a missing seed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({}, 404)),
    );
    await expect(seeds.loadSeed('gone.json', DIM)).rejects.toThrow('seed 404 for gone.json');
  });
});

describe('listSeeds', () => {
  it('fetches the manifest once and caches it', async () => {
    const fetch = vi.fn(async () => jsonResponse({ books: [{ slug: 'art-of-war' }] }));
    vi.stubGlobal('fetch', fetch);
    await seeds.listSeeds();
    const manifest = await seeds.listSeeds();
    expect(manifest.books[0].slug).toBe('art-of-war');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('retries after a failed manifest fetch instead of caching the failure', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 500))
      .mockResolvedValueOnce(jsonResponse({ books: [] }));
    vi.stubGlobal('fetch', fetch);
    await expect(seeds.listSeeds()).rejects.toThrow('manifest 500');
    await expect(seeds.listSeeds()).resolves.toEqual({ books: [] });
  });
});

describe('the shipped manifest', () => {
  it('points every book at a seed and cover file that exist', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = path.resolve(import.meta.dirname, '../../public-mobile');
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, 'assets/seeds/manifest.json'), 'utf-8'),
    );
    expect(manifest.books.length).toBeGreaterThan(0);
    for (const book of manifest.books) {
      expect(fs.existsSync(path.join(root, book.seedPath))).toBe(true);
      expect(fs.existsSync(path.join(root, book.coverPath))).toBe(true);
    }
  });
});
