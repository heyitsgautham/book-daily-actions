import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../../src/app.js';
import { createBookStore } from '../../src/bookStore.js';

// A real app wired to a throwaway data and upload directory.
export function makeTestApp(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dailypage-test-'));
  const store = createBookStore(path.join(dir, 'data', 'books.json'));
  const uploadDir = path.join(dir, 'uploads');
  const app = createApp({ store, uploadDir, ...options });
  return {
    app,
    store,
    uploadDir,
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

export function seedBook(store, overrides = {}) {
  const book = {
    id: 'book-1',
    title: 'Field Notes',
    author: 'A. Writer',
    pages: 3,
    uploadedAt: '2026-03-01T00:00:00.000Z',
    actions: [
      { id: 'act-1', text: 'Walk outside.', position: 0, tried: false, triedDates: [] },
      { id: 'act-2', text: 'Write a list.', position: 1, tried: false, triedDates: [] },
    ],
    ...overrides,
  };
  store.save([book, ...store.load()]);
  return book;
}
