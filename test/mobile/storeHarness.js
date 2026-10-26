// Shared setup for the store tests. Importing this file registers the
// service fakes and the clock and time zone hooks for the importing test file.
//
// The store reads localStorage when it loads, and talks to Gemini, IndexedDB
// and the native widget through these services. Each test gets a fresh store
// module over its own storage, with the services replaced by fakes.
import { afterEach, beforeEach, vi } from 'vitest';
import { memoryStorage } from './memoryStorage.js';

export const SERVICES = '../../public-mobile/src/services';
vi.mock('../../public-mobile/src/services/gemini.js', () => ({
  hasApiKey: vi.fn(() => true),
  embedBatch: vi.fn(),
}));
vi.mock('../../public-mobile/src/services/rag.js', () => ({ buildDailyPlan: vi.fn() }));
vi.mock('../../public-mobile/src/services/widget.js', () => ({
  updateWidget: vi.fn(),
  drainWidgetDoneQueue: vi.fn(async () => []),
}));
vi.mock('../../public-mobile/src/services/vectorStore.js', () => ({
  putChunks: vi.fn(),
  deleteByBook: vi.fn(),
  countByBook: vi.fn(),
}));
vi.mock('../../public-mobile/src/services/pdf.js', () => ({
  readPdfPages: vi.fn(),
  guessTitle: vi.fn(),
}));
vi.mock('../../public-mobile/src/services/covers.js', () => ({
  resolveStoredCover: (_title, coverUrl) => coverUrl,
  fetchCoverUrl: vi.fn(async () => ''),
}));
vi.mock('../../public-mobile/src/services/notify.js', () => ({ rescheduleNotify: vi.fn() }));
vi.mock('../../public-mobile/src/services/seeds.js', () => ({
  listSeeds: vi.fn(),
  loadSeed: vi.fn(),
}));

export const PLAN_KEY = 'dailypage:plan:v2';
export const ROUTINE_KEY = 'dailypage:routine:v2';
export const BOOKS_KEY = 'dailypage:books:v1';

export const SHELF = [
  { id: 'b1', title: 'The Art of War', author: 'Sun Tzu', indexed: true },
  { id: 'b2', title: 'Half Read', author: '', indexed: false },
];

let storage;
let previousTz;

// The fake localStorage behind the store that loadStore() last built.
export function currentStorage() {
  return storage;
}

export async function loadStore(initial = {}) {
  vi.resetModules();
  storage = memoryStorage({ [BOOKS_KEY]: JSON.stringify(SHELF), ...initial });
  globalThis.localStorage = storage;
  const store = await import('../../public-mobile/src/state/store.js');
  const rag = await import(`${SERVICES}/rag.js`);
  const widget = await import(`${SERVICES}/widget.js`);
  const gemini = await import(`${SERVICES}/gemini.js`);
  return { store, rag, widget, gemini };
}

export function savedPlan() {
  return JSON.parse(storage.getItem(PLAN_KEY));
}

export function item(id, extra = {}) {
  return { id, action: `Do ${id}.`, bookId: 'b1', chunkId: `c-${id}`, status: 'pending', ...extra };
}

// What buildDailyPlan returns for `count` fresh actions.
export function built(count, transcript = '') {
  return {
    transcript,
    items: Array.from({ length: count }, (_, i) => ({
      action: `Fresh action ${i + 1}.`,
      bookId: 'b1',
      page: i + 1,
      chunkId: `fresh-${i + 1}`,
      sourceQuote: 'A quote.',
    })),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  // Pin the zone so "today" means the same date on every machine. Tests about
  // local midnight set their own zone.
  previousTz = process.env.TZ;
  process.env.TZ = 'UTC';
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-03-10T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  if (previousTz === undefined) delete process.env.TZ;
  else process.env.TZ = previousTz;
  delete globalThis.localStorage;
});
