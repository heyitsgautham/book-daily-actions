// Pure book and action logic. Every function takes its inputs, including the
// current time, as arguments so callers and tests control the clock.

import { randomUUID } from 'node:crypto';

/** @typedef {import('./types.js').Action} Action */
/** @typedef {import('./types.js').Book} Book */

// Local calendar date as YYYY-MM-DD. Tried dates use the same local day as
// today's pick, so an action tried at 1 a.m. counts for the day it was shown.
/** @param {Date} date */
export function localDay(date) {
  const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Day of the year in local time, 1 on January 1st. Counting whole calendar
// days through Date.UTC keeps a 23-hour daylight saving day from shifting
// the rollover to 1 a.m. for the rest of the summer.
/** @param {Date} date */
export function dayOfYear(date) {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return (day - Date.UTC(date.getFullYear(), 0, 0)) / 86400000;
}

/**
 * @param {{
 *   title: string, author: string, pages?: number, actions: string[], now: Date,
 *   newId?: () => string
 * }} input
 * @returns {Book}
 */
export function createBook({ title, author, pages, actions, now, newId = randomUUID }) {
  return {
    id: newId(),
    title: String(title).trim(),
    author: String(author).trim(),
    pages: pages || 0,
    uploadedAt: now.toISOString(),
    actions: actions.map((text, i) => ({
      id: newId(),
      text,
      position: i,
      tried: false,
      triedDates: [],
    })),
  };
}

// Records (or with undo, removes) today's date on an action. An action counts
// as tried while it has at least one tried date. Mutates and returns it.
/**
 * @param {Action} action
 * @param {{ undo?: boolean, now: Date }} options
 */
export function setTried(action, { undo = false, now }) {
  const today = localDay(now);
  const dates = action.triedDates || [];
  if (undo) {
    action.triedDates = dates.filter((d) => d !== today);
    action.tried = action.triedDates.length > 0;
  } else {
    action.triedDates = Array.from(new Set([...dates, today]));
    action.tried = true;
  }
  return action;
}

// Rotates through every action across all books by day of year, so the pick
// is stable for a whole day and changes at local midnight.
/**
 * @param {Book[]} books
 * @param {Date} now
 * @returns {import('./types.js').TodayPick | null}
 */
export function pickToday(books, now) {
  /** @type {import('./types.js').TodayPick[]} */
  const all = [];
  for (const b of books) {
    for (const a of b.actions) {
      all.push({ book: { id: b.id, title: b.title, author: b.author }, action: a });
    }
  }
  if (!all.length) return null;
  return all[dayOfYear(now) % all.length];
}

/**
 * @param {Book[]} books
 * @returns {import('./types.js').Stats}
 */
export function computeStats(books) {
  let total = 0;
  let tried = 0;
  let sessions = 0;
  const dateSet = new Set();
  for (const b of books) {
    for (const a of b.actions) {
      total++;
      if (a.tried) tried++;
      for (const d of a.triedDates || []) {
        sessions++;
        dateSet.add(d);
      }
    }
  }
  return { books: books.length, total, tried, sessions, daysActive: dateSet.size };
}
