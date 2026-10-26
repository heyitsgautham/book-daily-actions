import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let store;

beforeEach(async () => {
  // A fresh in-memory IndexedDB and a fresh module, so the cached
  // connection inside vectorStore.js never leaks between tests.
  globalThis.indexedDB = new IDBFactory();
  globalThis.IDBKeyRange = IDBKeyRange;
  vi.resetModules();
  store = await import('../../public-mobile/src/services/vectorStore.js');
});

const chunk = (idx, text = `Passage ${idx}.`) => ({ idx, page: idx + 1, text });

describe('vectorStore', () => {
  it('stores chunks with their embeddings and counts them per book', async () => {
    await store.putChunks(
      'a',
      [chunk(0), chunk(1)],
      [new Float32Array([1, 0]), new Float32Array([0, 1])],
    );
    await store.putChunks('b', [chunk(0)], [new Float32Array([1, 1])]);
    expect(await store.countByBook('a')).toBe(2);
    expect(await store.countByBook('b')).toBe(1);
    const all = await store.getAllChunks();
    expect(all.map((c) => [c.bookId, c.idx, c.page, c.text])).toEqual([
      ['a', 0, 1, 'Passage 0.'],
      ['a', 1, 2, 'Passage 1.'],
      ['b', 0, 1, 'Passage 0.'],
    ]);
    expect(Array.from(all[0].embedding)).toEqual([1, 0]);
  });

  it('accepts an empty chunk list', async () => {
    await store.putChunks('a', [], []);
    expect(await store.countByBook('a')).toBe(0);
  });

  it('deletes one book and keeps the others', async () => {
    await store.putChunks(
      'a',
      [chunk(0), chunk(1)],
      [new Float32Array([1]), new Float32Array([1])],
    );
    await store.putChunks('b', [chunk(0)], [new Float32Array([1])]);
    await store.deleteByBook('a');
    expect(await store.countByBook('a')).toBe(0);
    expect(await store.countByBook('b')).toBe(1);
  });

  it('limits getAllChunks to the scoped books', async () => {
    await store.putChunks('a', [chunk(0)], [new Float32Array([1])]);
    await store.putChunks('b', [chunk(0)], [new Float32Array([1])]);
    expect((await store.getAllChunks(['b'])).map((c) => c.bookId)).toEqual(['b']);
  });

  it('ranks chunks by cosine similarity and keeps the top k', async () => {
    await store.putChunks(
      'a',
      [chunk(0, 'east'), chunk(1, 'north'), chunk(2, 'north-east')],
      [new Float32Array([1, 0]), new Float32Array([0, 1]), new Float32Array([1, 1])],
    );
    const top = await store.cosineTopK(new Float32Array([0, 2]), 2);
    expect(top.map((c) => c.text)).toEqual(['north', 'north-east']);
    expect(top[0].score).toBeCloseTo(1);
    expect(top[1].score).toBeCloseTo(Math.SQRT1_2);
  });

  it('scores a zero vector as 0 instead of NaN', async () => {
    await store.putChunks('a', [chunk(0)], [new Float32Array([0, 0])]);
    const [only] = await store.cosineTopK(new Float32Array([1, 0]), 1);
    expect(only.score).toBe(0);
  });
});
