import { describe, expect, it } from 'vitest';
import {
  computeStats,
  createBook,
  dayOfYear,
  localDay,
  pickToday,
  setTried,
} from '../src/books.js';
import { withTimezone } from './helpers/timezone.js';

const NOON = new Date('2026-03-10T12:00:00Z');

function counter() {
  let n = 0;
  return () => `id-${++n}`;
}

function book(id, actionTexts, extra = {}) {
  return {
    id,
    title: `Book ${id}`,
    author: 'Test Author',
    actions: actionTexts.map((text, i) => ({
      id: `${id}-a${i}`,
      text,
      tried: false,
      triedDates: [],
    })),
    ...extra,
  };
}

describe('localDay', () => {
  it('returns the local calendar date, not the UTC one', () => {
    const instant = new Date('2026-01-05T20:00:00Z');
    expect(withTimezone('Asia/Kolkata', () => localDay(instant))).toBe('2026-01-06');
    expect(withTimezone('America/Los_Angeles', () => localDay(instant))).toBe('2026-01-05');
  });

  it('zero-pads month and day', () => {
    expect(localDay(new Date(2026, 1, 3, 12))).toBe('2026-02-03');
  });
});

describe('dayOfYear', () => {
  it('is 1 on January 1st and 365 on December 31st of a common year', () => {
    expect(dayOfYear(new Date(2026, 0, 1, 9))).toBe(1);
    expect(dayOfYear(new Date(2026, 11, 31, 9))).toBe(365);
  });

  it('counts the leap day', () => {
    expect(dayOfYear(new Date(2028, 2, 1, 9))).toBe(61);
  });

  it('rolls over at midnight after the spring daylight saving change', () => {
    withTimezone('America/New_York', () => {
      // Clocks went forward on Sunday 8 March 2026 in New York.
      expect(dayOfYear(new Date(2026, 2, 8, 23, 30))).toBe(67);
      expect(dayOfYear(new Date(2026, 2, 9, 0, 30))).toBe(68);
      expect(dayOfYear(new Date(2026, 6, 1, 0, 15))).toBe(182);
    });
  });

  it('rolls over at midnight after the autumn daylight saving change', () => {
    withTimezone('Europe/London', () => {
      // Clocks went back on Sunday 25 October 2026 in London.
      expect(dayOfYear(new Date(2026, 9, 25, 23, 45))).toBe(298);
      expect(dayOfYear(new Date(2026, 9, 26, 0, 5))).toBe(299);
    });
  });
});

describe('createBook', () => {
  it('builds a book with untried actions in order', () => {
    const b = createBook({
      title: '  Field Notes ',
      author: ' A. Writer ',
      pages: 12,
      actions: ['Walk.', 'Write.'],
      now: NOON,
      newId: counter(),
    });
    expect(b).toEqual({
      id: 'id-1',
      title: 'Field Notes',
      author: 'A. Writer',
      pages: 12,
      uploadedAt: '2026-03-10T12:00:00.000Z',
      actions: [
        { id: 'id-2', text: 'Walk.', position: 0, tried: false, triedDates: [] },
        { id: 'id-3', text: 'Write.', position: 1, tried: false, triedDates: [] },
      ],
    });
  });

  it('defaults pages to 0 and generates UUIDs when no id factory is given', () => {
    const b = createBook({ title: 'T', author: '', pages: undefined, actions: ['Go.'], now: NOON });
    expect(b.pages).toBe(0);
    expect(b.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(b.actions[0].id).not.toBe(b.id);
  });
});

describe('setTried', () => {
  it('adds today once, even when marked twice', () => {
    const a = { tried: false, triedDates: [] };
    setTried(a, { now: NOON });
    setTried(a, { now: NOON });
    expect(a).toEqual({ tried: true, triedDates: ['2026-03-10'] });
  });

  it('keeps earlier dates when marking a new day', () => {
    const a = { tried: true, triedDates: ['2026-03-09'] };
    setTried(a, { now: NOON });
    expect(a.triedDates).toEqual(['2026-03-09', '2026-03-10']);
  });

  it('undo removes only today and keeps tried while older dates remain', () => {
    const a = { tried: true, triedDates: ['2026-03-09', '2026-03-10'] };
    setTried(a, { undo: true, now: NOON });
    expect(a).toEqual({ tried: true, triedDates: ['2026-03-09'] });
  });

  it('undo clears tried when today was the only date', () => {
    const a = { tried: true, triedDates: ['2026-03-10'] };
    setTried(a, { undo: true, now: NOON });
    expect(a).toEqual({ tried: false, triedDates: [] });
  });

  it('records the same local day that pickToday uses', () => {
    // 01:30 on 11 March in India is still 10 March in UTC.
    const lateNight = new Date('2026-03-10T20:00:00Z');
    withTimezone('Asia/Kolkata', () => {
      const a = setTried({ tried: false, triedDates: [] }, { now: lateNight });
      expect(a.triedDates).toEqual(['2026-03-11']);
      expect(dayOfYear(lateNight)).toBe(70);
    });
  });

  it('tolerates actions saved without a triedDates list', () => {
    const a = { tried: false };
    setTried(a, { now: NOON });
    expect(a.triedDates).toEqual(['2026-03-10']);
  });
});

describe('pickToday', () => {
  it('returns null with no books or no actions', () => {
    expect(pickToday([], NOON)).toBeNull();
    expect(pickToday([book('b1', [])], NOON)).toBeNull();
  });

  it('rotates through actions across books by day of year', () => {
    const books = [book('b1', ['one', 'two']), book('b2', ['three'])];
    const jan1 = new Date(2026, 0, 1, 9);
    const jan2 = new Date(2026, 0, 2, 9);
    const jan3 = new Date(2026, 0, 3, 9);
    // Day 1 % 3 = 1, day 2 % 3 = 2, day 3 % 3 = 0.
    expect(pickToday(books, jan1).action.text).toBe('two');
    expect(pickToday(books, jan2).action.text).toBe('three');
    expect(pickToday(books, jan3).action.text).toBe('one');
  });

  it('includes a summary of the owning book', () => {
    const pick = pickToday([book('b1', ['only'])], NOON);
    expect(pick.book).toEqual({ id: 'b1', title: 'Book b1', author: 'Test Author' });
  });
});

describe('computeStats', () => {
  it('counts books, actions, tried actions, sessions and distinct active days', () => {
    const b1 = book('b1', ['a', 'b']);
    b1.actions[0].tried = true;
    b1.actions[0].triedDates = ['2026-03-01', '2026-03-02'];
    const b2 = book('b2', ['c']);
    b2.actions[0].tried = true;
    b2.actions[0].triedDates = ['2026-03-02'];
    expect(computeStats([b1, b2])).toEqual({
      books: 2,
      total: 3,
      tried: 2,
      sessions: 3,
      daysActive: 2,
    });
  });

  it('returns zeros for an empty shelf', () => {
    expect(computeStats([])).toEqual({ books: 0, total: 0, tried: 0, sessions: 0, daysActive: 0 });
  });
});
