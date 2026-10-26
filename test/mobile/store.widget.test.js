import { describe, expect, it } from 'vitest';
import { SERVICES, PLAN_KEY, loadStore, savedPlan, item } from './storeHarness.js';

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
