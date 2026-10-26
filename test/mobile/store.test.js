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

describe('addBook', () => {
  const PAGES = [
    {
      page: 1,
      text: 'Walk outside for ten minutes every morning before you start work. '.repeat(20),
    },
    { page: 2, text: 'Write down three things you want to finish before lunch today. '.repeat(20) },
  ];

  async function setup() {
    const ctx = await loadStore({ [BOOKS_KEY]: '[]' });
    const pdf = await import(`${SERVICES}/pdf.js`);
    const covers = await import(`${SERVICES}/covers.js`);
    const vectors = await import(`${SERVICES}/vectorStore.js`);
    pdf.readPdfPages.mockResolvedValue({ pages: PAGES, numpages: 2 });
    ctx.gemini.embedBatch.mockImplementation(async (texts) =>
      texts.map(() => new Float32Array([1, 0])),
    );
    return { ...ctx, pdf, covers, vectors };
  }

  it('indexes the PDF and saves the book without waiting for its cover', async () => {
    const { store, covers, vectors } = await setup();
    let answerCover;
    covers.fetchCoverUrl.mockReturnValue(new Promise((resolve) => (answerCover = resolve)));
    const phases = [];

    const book = await store.addBook({ name: 'notes.pdf' }, ' Field Notes ', 'A. Writer', (p) =>
      phases.push(p.phase),
    );

    expect(book).toMatchObject({
      title: 'Field Notes',
      author: 'A. Writer',
      pages: 2,
      indexed: true,
    });
    expect(book.coverUrl).toBe('');
    expect(book.chunks).toBeGreaterThan(0);
    expect(vectors.putChunks).toHaveBeenCalledWith(book.id, expect.any(Array), expect.any(Array));
    expect(phases.at(-1)).toBe('done');
    expect(store.getBooks().map((b) => b.id)).toEqual([book.id]);

    answerCover('https://covers.example/1.jpg');
    await vi.waitFor(() =>
      expect(store.getBook(book.id).coverUrl).toBe('https://covers.example/1.jpg'),
    );
    expect(JSON.parse(storage.getItem(BOOKS_KEY))[0].coverUrl).toBe('https://covers.example/1.jpg');
  });

  it('keeps a book removed before its cover arrives removed', async () => {
    const { store, covers } = await setup();
    let answerCover;
    covers.fetchCoverUrl.mockReturnValue(new Promise((resolve) => (answerCover = resolve)));
    const book = await store.addBook({ name: 'notes.pdf' }, 'Field Notes', '');
    await store.removeBook(book.id);
    answerCover('https://covers.example/1.jpg');
    await new Promise((r) => setTimeout(r, 0));
    expect(store.getBooks()).toEqual([]);
  });

  it('refuses a PDF with no text', async () => {
    const { store, pdf } = await setup();
    pdf.readPdfPages.mockResolvedValue({ pages: [{ page: 1, text: '' }], numpages: 1 });
    await expect(store.addBook({ name: 'scan.pdf' }, '', '')).rejects.toThrow(
      'Could not extract text from this PDF.',
    );
    expect(store.getBooks()).toEqual([]);
  });
});

describe('addSeedBook', () => {
  it('installs a seed once and returns the same book on a second tap', async () => {
    const { store } = await loadStore({ [BOOKS_KEY]: '[]' });
    const seeds = await import(`${SERVICES}/seeds.js`);
    seeds.listSeeds.mockResolvedValue({
      dim: 2,
      books: [{ slug: 'art-of-war', seedPath: 'x.json' }],
    });
    seeds.loadSeed.mockResolvedValue({
      title: 'The Art of War',
      author: 'Sun Tzu',
      pages: 130,
      coverPath: 'assets/covers/art-of-war.svg',
      chunks: [{ idx: 0, page: 1, text: 'All warfare is based on deception.' }],
      vectors: [new Float32Array([1, 0])],
    });
    const first = await store.addSeedBook('art-of-war');
    const second = await store.addSeedBook('art-of-war');
    expect(second).toBe(first);
    expect(seeds.loadSeed).toHaveBeenCalledTimes(1);
    expect(first).toMatchObject({ seedSlug: 'art-of-war', chunks: 1, indexed: true });
    await expect(store.addSeedBook('missing')).rejects.toThrow('Unknown seed: missing');
  });
});

describe('removeBook', () => {
  it("deletes the book's chunks and drops its items from today's plan", async () => {
    const plan = { date: '2026-03-10', items: [item('a'), item('b', { bookId: 'b2' })] };
    const { store } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    const vectors = await import(`${SERVICES}/vectorStore.js`);
    await store.removeBook('b1');
    expect(vectors.deleteByBook).toHaveBeenCalledWith('b1');
    expect(store.getBooks().map((b) => b.id)).toEqual(['b2']);
    expect(savedPlan().items.map((it) => it.id)).toEqual(['b']);
  });
});

describe('routine and plan edits', () => {
  it('keeps the actions carried from yesterday when the morning routine is recorded', async () => {
    const yesterday = {
      date: '2026-03-09',
      items: [item('later', { status: 'postponed' }), item('done', { status: 'done' })],
    };
    const { store, rag } = await loadStore({ [PLAN_KEY]: JSON.stringify(yesterday) });
    rag.buildDailyPlan.mockResolvedValue(built(4));
    // The Today screen renders first, which carries the postponed item into a shell.
    expect(store.getPlanShell().items.map((it) => it.id)).toEqual(['later']);
    store.setRoutine('Two meetings and a long run.');
    const plan = await store.generateTodayPlan();
    expect(plan.items[0]).toMatchObject({ id: 'later', carried: true, status: 'pending' });
    expect(plan.items).toHaveLength(5);
    expect(rag.buildDailyPlan.mock.calls[0][0].count).toBe(4);
  });

  it('re-dictating later in the day rebuilds only the fresh actions', async () => {
    const today = {
      date: '2026-03-10',
      items: [item('kept', { carried: true }), item('fresh-1'), item('fresh-2')],
    };
    const { store, rag } = await loadStore({ [PLAN_KEY]: JSON.stringify(today) });
    rag.buildDailyPlan.mockResolvedValue(built(4));
    store.setRoutine('Changed my mind.');
    const plan = await store.generateTodayPlan();
    expect(plan.items.map((it) => it.id)[0]).toBe('kept');
    expect(plan.items.map((it) => it.id)).not.toContain('fresh-1');
  });

  it("recording a routine drops today's plan so it is rebuilt around it", async () => {
    const plan = { date: '2026-03-10', items: [item('a')] };
    const { store } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    expect(store.setRoutine('  Busy day.  ')).toEqual({
      date: '2026-03-10',
      transcript: 'Busy day.',
    });
    expect(store.getRoutine()).toEqual({ date: '2026-03-10', transcript: 'Busy day.' });
    expect(storage.getItem(PLAN_KEY)).toBeNull();
    store.clearRoutine();
    expect(store.getRoutine()).toBeNull();
  });

  it('sets one item status', async () => {
    const plan = { date: '2026-03-10', items: [item('a'), item('b')] };
    const { store } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    store.setPlanItemStatus('b', 'skipped');
    expect(savedPlan().items.map((it) => it.status)).toEqual(['pending', 'skipped']);
  });

  it('swaps one item for a fresh action from an unused passage', async () => {
    const plan = { date: '2026-03-10', transcript: 'Gym day.', items: [item('a'), item('b')] };
    const { store, rag } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    rag.buildDailyPlan.mockResolvedValue(built(1));
    await store.regenPlanItem('b');
    const call = rag.buildDailyPlan.mock.calls[0][0];
    expect(call).toMatchObject({ routineTranscript: 'Gym day.', scopeBookIds: ['b1'], count: 1 });
    expect([...call.excludeChunkIds]).toEqual(['c-a', 'c-b']);
    expect(savedPlan().items[1]).toMatchObject({
      id: 'b',
      action: 'Fresh action 1.',
      status: 'pending',
    });
  });
});

describe('cover retry at launch', () => {
  it('looks up covers again for books that have none', async () => {
    vi.resetModules();
    const covers = await import(`${SERVICES}/covers.js`);
    covers.fetchCoverUrl.mockImplementation(async (title) =>
      title === 'Half Read' ? 'https://covers.example/half.jpg' : '',
    );
    const { store } = await loadStore();
    expect(covers.fetchCoverUrl).toHaveBeenCalledWith('Half Read', '');
    await vi.waitFor(() =>
      expect(store.getBook('b2').coverUrl).toBe('https://covers.example/half.jpg'),
    );
  });
});

describe('a plan replaced without a restart', () => {
  it("logs yesterday's plan before today's replaces it", async () => {
    // The app stayed in the background overnight, so the launch-time rollup
    // never ran before the user built today's plan.
    const yesterday = {
      date: '2026-03-09',
      items: [item('a', { status: 'done' }), item('b', { status: 'skipped' })],
    };
    const { store, rag } = await loadStore({ [PLAN_KEY]: JSON.stringify(yesterday) });
    rag.buildDailyPlan.mockResolvedValue(built(5));
    await store.generateTodayPlan();
    expect(JSON.parse(storage.getItem('dailypage:log:v1'))).toEqual({
      '2026-03-09': { done: 1, skipped: 1, postponed: 0 },
    });
    expect(store.getStats()).toMatchObject({ done: 1, skipped: 1, daysActive: 1 });
  });
});
