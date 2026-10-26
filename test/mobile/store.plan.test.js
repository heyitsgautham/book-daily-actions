import { describe, expect, it, vi } from 'vitest';
import {
  PLAN_KEY,
  ROUTINE_KEY,
  BOOKS_KEY,
  SHELF,
  loadStore,
  savedPlan,
  item,
  built,
  currentStorage,
} from './storeHarness.js';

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
    expect(JSON.parse(currentStorage().getItem('dailypage:log:v1'))).toEqual({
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
    expect(currentStorage().getItem(PLAN_KEY)).toBeNull();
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
    expect(JSON.parse(currentStorage().getItem('dailypage:log:v1'))).toEqual({
      '2026-03-09': { done: 1, skipped: 1, postponed: 0 },
    });
    expect(store.getStats()).toMatchObject({ done: 1, skipped: 1, daysActive: 1 });
  });
});
