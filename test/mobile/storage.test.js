import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadBooks, saveBooks, uuid } from '../../public-mobile/src/services/storage.js';
import { memoryStorage } from './memoryStorage.js';

beforeEach(() => {
  globalThis.localStorage = memoryStorage();
});
afterEach(() => {
  delete globalThis.localStorage;
});

describe('book storage', () => {
  it('starts empty and round-trips the shelf', () => {
    expect(loadBooks()).toEqual([]);
    saveBooks([{ id: 'a', title: 'Field Notes' }]);
    expect(loadBooks()).toEqual([{ id: 'a', title: 'Field Notes' }]);
  });

  it('reads unparsable storage as an empty shelf', () => {
    localStorage.setItem('dailypage:books:v1', '[{"id":');
    expect(loadBooks()).toEqual([]);
  });

  it('makes v4 UUIDs, with or without crypto.randomUUID', () => {
    const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(uuid()).toMatch(v4);
    const original = crypto.randomUUID;
    try {
      crypto.randomUUID = undefined;
      const ids = new Set(Array.from({ length: 50 }, () => uuid()));
      expect(ids.size).toBe(50);
      for (const id of ids) expect(id).toMatch(v4);
    } finally {
      crypto.randomUUID = original;
    }
  });
});
