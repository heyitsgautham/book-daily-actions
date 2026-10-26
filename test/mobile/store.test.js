import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from './memoryStorage.js';

// The store reads localStorage when it loads, and talks to Gemini, IndexedDB
// and the native widget through these services. Each test gets a fresh store
// module over its own storage, with the services replaced by fakes.
const SERVICES = '../../public-mobile/src/services';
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

const PLAN_KEY = 'dailypage:plan:v2';
const ROUTINE_KEY = 'dailypage:routine:v2';
const BOOKS_KEY = 'dailypage:books:v1';

const SHELF = [
  { id: 'b1', title: 'The Art of War', author: 'Sun Tzu', indexed: true },
  { id: 'b2', title: 'Half Read', author: '', indexed: false },
];

let storage;
let previousTz;

async function loadStore(initial = {}) {
  vi.resetModules();
  storage = memoryStorage({ [BOOKS_KEY]: JSON.stringify(SHELF), ...initial });
  globalThis.localStorage = storage;
  const store = await import('../../public-mobile/src/state/store.js');
  const rag = await import(`${SERVICES}/rag.js`);
  const widget = await import(`${SERVICES}/widget.js`);
  const gemini = await import(`${SERVICES}/gemini.js`);
  return { store, rag, widget, gemini };
}

function savedPlan() {
  return JSON.parse(storage.getItem(PLAN_KEY));
}

function item(id, extra = {}) {
  return { id, action: `Do ${id}.`, bookId: 'b1', chunkId: `c-${id}`, status: 'pending', ...extra };
}

// What buildDailyPlan returns for `count` fresh actions.
function built(count, transcript = '') {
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

describe('getPlanShell', () => {
  it("returns today's plan unchanged", async () => {
    const plan = { date: '2026-03-10', items: [item('a')], transcript: 't' };
    const { store } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    expect(store.getPlanShell()).toEqual(plan);
  });

  it('returns null when yesterday left nothing postponed', async () => {
    const plan = { date: '2026-03-09', items: [item('a', { status: 'done' })] };
    const { store } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    expect(store.getPlanShell()).toBeNull();
  });

  it('carries postponed items into today, at most twice each', async () => {
    const plan = {
      date: '2026-03-09',
      items: [
        item('first', { status: 'postponed' }),
        item('second', { status: 'postponed', postponeCount: 1 }),
        item('third', { status: 'postponed', postponeCount: 2 }),
        item('done', { status: 'done' }),
      ],
    };
    const { store } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    const shell = store.getPlanShell();
    expect(shell.date).toBe('2026-03-10');
    expect(shell.items.map((it) => [it.id, it.status, it.carried, it.postponeCount])).toEqual([
      ['first', 'pending', true, 1],
      ['second', 'pending', true, 2],
    ]);
    expect(savedPlan()).toEqual(shell);
  });
});

describe('generateTodayPlan', () => {
  it('refuses without a Gemini key', async () => {
    const { store, gemini } = await loadStore();
    gemini.hasApiKey.mockReturnValueOnce(false);
    await expect(store.generateTodayPlan()).rejects.toThrow('Gemini API key not set');
  });

  it('refuses when no book is indexed yet', async () => {
    const { store } = await loadStore({ [BOOKS_KEY]: JSON.stringify([SHELF[1]]) });
    await expect(store.generateTodayPlan()).rejects.toThrow('No indexed books yet');
  });

  it("asks for the day's count from indexed books, grounded in today's routine", async () => {
    const routine = { date: '2026-03-10', transcript: 'Long meetings, then the gym.' };
    const { store, rag, widget } = await loadStore({
      [ROUTINE_KEY]: JSON.stringify(routine),
      'dailypage:actions-per-day:v1': '4',
    });
    rag.buildDailyPlan.mockResolvedValue(built(4, 'Long meetings, then the gym.'));

    const plan = await store.generateTodayPlan();

    expect(rag.buildDailyPlan).toHaveBeenCalledWith({
      routineTranscript: 'Long meetings, then the gym.',
      scopeBookIds: ['b1'],
      count: 4,
    });
    expect(plan.date).toBe('2026-03-10');
    expect(plan.items).toHaveLength(4);
    expect(plan.items[0]).toMatchObject({
      action: 'Fresh action 1.',
      chunkId: 'fresh-1',
      status: 'pending',
      postponeCount: 0,
    });
    expect(savedPlan()).toEqual(plan);
    expect(widget.updateWidget).toHaveBeenLastCalledWith({
      hasPlan: true,
      items: plan.items.map((it) => ({
        id: it.id,
        action: it.action,
        book: 'The Art of War',
        status: 'pending',
      })),
    });
  });

  it('ignores the routine for a surprise plan', async () => {
    const routine = { date: '2026-03-10', transcript: 'Packed day.' };
    const { store, rag } = await loadStore({ [ROUTINE_KEY]: JSON.stringify(routine) });
    rag.buildDailyPlan.mockResolvedValue(built(5));
    await store.generateTodayPlan({ surprise: true });
    expect(rag.buildDailyPlan.mock.calls[0][0].routineTranscript).toBe('');
  });

  it('ignores a routine recorded on an earlier day', async () => {
    const routine = { date: '2026-03-09', transcript: 'Yesterday.' };
    const { store, rag } = await loadStore({ [ROUTINE_KEY]: JSON.stringify(routine) });
    rag.buildDailyPlan.mockResolvedValue(built(5));
    await store.generateTodayPlan();
    expect(rag.buildDailyPlan.mock.calls[0][0].routineTranscript).toBe('');
  });

  it('puts carried items first and only fills the remaining slots', async () => {
    const yesterday = {
      date: '2026-03-09',
      items: [item('kept', { status: 'postponed' }), item('gone', { status: 'skipped' })],
    };
    const { store, rag } = await loadStore({ [PLAN_KEY]: JSON.stringify(yesterday) });
    rag.buildDailyPlan.mockResolvedValue(built(4));

    const plan = await store.generateTodayPlan();

    expect(rag.buildDailyPlan.mock.calls[0][0].count).toBe(4);
    expect(plan.items.map((it) => it.id)[0]).toBe('kept');
    expect(plan.items).toHaveLength(5);
  });

  it('skips Gemini when carried items already fill the day', async () => {
    const yesterday = {
      date: '2026-03-09',
      items: ['a', 'b', 'c'].map((id) => item(id, { status: 'postponed' })),
    };
    const { store, rag } = await loadStore({
      [PLAN_KEY]: JSON.stringify(yesterday),
      'dailypage:actions-per-day:v1': '3',
    });
    const plan = await store.generateTodayPlan();
    expect(rag.buildDailyPlan).not.toHaveBeenCalled();
    expect(plan.items.map((it) => it.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('syncWidget', () => {
  it('clears the widget when there is no plan', async () => {
    const { store, widget } = await loadStore();
    store.syncWidget();
    expect(widget.updateWidget).toHaveBeenCalledWith({ hasPlan: false, items: [] });
  });

  it("clears the widget when the stored plan is yesterday's", async () => {
    const plan = { date: '2026-03-09', items: [item('a')] };
    const { store, widget } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    store.syncWidget();
    expect(widget.updateWidget).toHaveBeenCalledWith({ hasPlan: false, items: [] });
  });

  it('sends every item with its book title and status', async () => {
    const plan = {
      date: '2026-03-10',
      items: [item('a', { status: 'done' }), item('b', { status: undefined, bookId: 'gone' })],
    };
    const { store, widget } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    store.syncWidget();
    expect(widget.updateWidget).toHaveBeenCalledWith({
      hasPlan: true,
      items: [
        { id: 'a', action: 'Do a.', book: 'The Art of War', status: 'done' },
        { id: 'b', action: 'Do b.', book: '', status: 'pending' },
      ],
    });
  });
});

describe('applyWidgetDoneQueue', () => {
  it('toggles each tapped item and saves the plan once', async () => {
    const plan = { date: '2026-03-10', items: [item('a'), item('b', { status: 'done' })] };
    const { store, widget } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    widget.drainWidgetDoneQueue.mockResolvedValue(['a', 'b', 'unknown']);
    await store.applyWidgetDoneQueue();
    expect(savedPlan().items.map((it) => it.status)).toEqual(['done', 'pending']);
    expect(widget.updateWidget).toHaveBeenCalledTimes(1);
  });

  it("drops taps made against yesterday's plan", async () => {
    const plan = { date: '2026-03-09', items: [item('a')] };
    const { store, widget } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    widget.drainWidgetDoneQueue.mockResolvedValue(['a']);
    await store.applyWidgetDoneQueue();
    expect(savedPlan().items[0].status).toBe('pending');
  });
});

describe('local midnight', () => {
  // 01:30 on 11 March in India, while UTC is still on 10 March.
  const AFTER_MIDNIGHT_IST = new Date('2026-03-10T20:00:00Z');

  it("starts a new plan day at the phone's midnight, not UTC midnight", async () => {
    process.env.TZ = 'Asia/Kolkata';
    vi.setSystemTime(AFTER_MIDNIGHT_IST);
    const lastNight = {
      date: '2026-03-10',
      items: [item('kept', { status: 'postponed' }), item('done', { status: 'done' })],
    };
    const { store } = await loadStore({ [PLAN_KEY]: JSON.stringify(lastNight) });
    const shell = store.getPlanShell();
    expect(shell.date).toBe('2026-03-11');
    expect(shell.items.map((it) => it.id)).toEqual(['kept']);
  });

  it('rolls up the previous local day once the phone passes midnight', async () => {
    process.env.TZ = 'Asia/Kolkata';
    vi.setSystemTime(AFTER_MIDNIGHT_IST);
    const lastNight = { date: '2026-03-10', items: [item('a', { status: 'done' })] };
    const { store } = await loadStore({ [PLAN_KEY]: JSON.stringify(lastNight) });
    store.rollupYesterdayIfNeeded();
    expect(JSON.parse(storage.getItem('dailypage:log:v1'))).toEqual({
      '2026-03-10': { done: 1, skipped: 0, postponed: 0 },
    });
  });

  it('counts the streak in local days west of Greenwich', async () => {
    // 20:00 on 10 March in New York is already 11 March in UTC.
    process.env.TZ = 'America/New_York';
    vi.setSystemTime(new Date('2026-03-11T00:00:00Z'));
    const log = {
      '2026-03-08': { done: 1 },
      '2026-03-09': { done: 2 },
    };
    const today = { date: '2026-03-10', items: [item('a', { status: 'done' })] };
    const { store } = await loadStore({
      'dailypage:log:v1': JSON.stringify(log),
      [PLAN_KEY]: JSON.stringify(today),
    });
    expect(store.getStreak()).toEqual({ streak: 3, graceUsed: false });
  });
});

describe('getStats', () => {
  it("counts yesterday's plan once after it is rolled up", async () => {
    const yesterday = {
      date: '2026-03-09',
      items: [
        item('a', { status: 'done' }),
        item('b', { status: 'done' }),
        item('c', { status: 'skipped' }),
      ],
    };
    const { store } = await loadStore({ [PLAN_KEY]: JSON.stringify(yesterday) });
    store.rollupYesterdayIfNeeded();
    expect(store.getStats()).toEqual({
      books: 1,
      done: 2,
      skipped: 1,
      postponed: 0,
      daysActive: 1,
    });
  });

  it("adds today's plan to the logged days", async () => {
    const log = { '2026-03-08': { done: 3, skipped: 0, postponed: 1 } };
    const today = {
      date: '2026-03-10',
      items: [item('a', { status: 'done' }), item('b', { status: 'postponed' }), item('c')],
    };
    const { store } = await loadStore({
      'dailypage:log:v1': JSON.stringify(log),
      [PLAN_KEY]: JSON.stringify(today),
    });
    expect(store.getStats()).toMatchObject({ done: 4, skipped: 0, postponed: 2 });
  });
});

describe('setActionsPerDay', () => {
  it('clamps the count and re-arms the notification that names it', async () => {
    const { store } = await loadStore();
    const notify = await import(`${SERVICES}/notify.js`);
    expect(store.setActionsPerDay('42')).toBe(10);
    expect(store.getActionsPerDay()).toBe(10);
    expect(store.setActionsPerDay('1')).toBe(3);
    expect(notify.rescheduleNotify).toHaveBeenCalledTimes(2);
  });
});
