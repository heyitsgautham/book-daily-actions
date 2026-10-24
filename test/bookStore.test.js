import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBookStore } from '../src/bookStore.js';

let dir;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dailypage-store-'));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('createBookStore', () => {
  it('creates the data directory and an empty shelf on first use', () => {
    const file = path.join(dir, 'nested', 'books.json');
    const store = createBookStore(file);
    expect(fs.readFileSync(file, 'utf-8')).toBe('[]');
    expect(store.load()).toEqual([]);
  });

  it('leaves an existing shelf untouched', () => {
    const file = path.join(dir, 'books.json');
    fs.writeFileSync(file, JSON.stringify([{ id: 'kept' }]));
    expect(createBookStore(file).load()).toEqual([{ id: 'kept' }]);
  });

  it('round-trips saved books as pretty JSON', () => {
    const file = path.join(dir, 'books.json');
    const store = createBookStore(file);
    store.save([{ id: 'a', actions: [] }]);
    expect(store.load()).toEqual([{ id: 'a', actions: [] }]);
    expect(fs.readFileSync(file, 'utf-8')).toContain('\n  {');
  });

  it('leaves no temp file behind after a save', () => {
    const store = createBookStore(path.join(dir, 'books.json'));
    store.save([]);
    expect(fs.readdirSync(dir)).toEqual(['books.json']);
  });

  it('reads a corrupt file as an empty shelf', () => {
    const file = path.join(dir, 'books.json');
    fs.writeFileSync(file, '{not json');
    expect(createBookStore(file).load()).toEqual([]);
  });
});
