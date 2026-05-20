// Central app state with pub/sub.
// Adds: seed on first run, day-state (carryover/skip/regen), routine themes.
import { loadBooks, saveBooks, uuid } from '../services/storage.js';
import { readPdfText } from '../services/pdf.js';
import { extractActions, guessTitle } from '../services/extract.js';
import { STARTER_BOOKS } from '../services/seed.js';

const TODAY_KEY = 'dailypage:today:v1';
const ROUTINE_KEY = 'dailypage:routine:v1';
const SEED_KEY = 'dailypage:seeded:v1';

const listeners = new Set();
let books = loadBooks();

// ---- one-time seed --------------------------------------------------------
function seedIfNeeded() {
  if (localStorage.getItem(SEED_KEY)) return;
  // Only seed if library is empty — avoid clobbering returning users' books.
  if (books.length === 0) {
    const now = new Date().toISOString();
    books = STARTER_BOOKS.map(sb => ({
      id: uuid(),
      title: sb.title,
      author: sb.author,
      pages: sb.pages,
      uploadedAt: now,
      seedKey: sb.seedKey,
      actions: sb.actions.map((a, i) => ({
        id: uuid(),
        text: a.text,
        themes: a.themes || [],
        position: i,
        tried: false,
        triedDates: [],
      })),
    }));
    saveBooks(books);
  }
  localStorage.setItem(SEED_KEY, '1');
}
seedIfNeeded();

function emit() { for (const fn of listeners) fn(); }
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function getBooks() { return books; }
export function getBook(id) { return books.find(b => b.id === id) || null; }

// ---- routine / themes -----------------------------------------------------
export function getRoutine() {
  try { return JSON.parse(localStorage.getItem(ROUTINE_KEY)) || null; } catch { return null; }
}
export function setRoutine(themes, transcript) {
  const r = { date: todayISO(), themes, transcript };
  localStorage.setItem(ROUTINE_KEY, JSON.stringify(r));
  // Clear today's pick so it re-curates against the new routine.
  localStorage.removeItem(TODAY_KEY);
  emit();
  return r;
}
export function clearRoutine() {
  localStorage.removeItem(ROUTINE_KEY);
  localStorage.removeItem(TODAY_KEY);
  emit();
}

// ---- today selection ------------------------------------------------------
function todayISO() { return new Date().toISOString().slice(0, 10); }

function allActionRefs(filterFn) {
  const refs = [];
  for (const b of books) for (const a of b.actions) {
    if (!filterFn || filterFn(b, a)) refs.push({ bookId: b.id, actionId: a.id });
  }
  return refs;
}

function resolveRef(ref) {
  if (!ref) return null;
  const book = getBook(ref.bookId);
  if (!book) return null;
  const action = book.actions.find(a => a.id === ref.actionId);
  if (!action) return null;
  return { book: { id: book.id, title: book.title, author: book.author }, action };
}

function pickByThemes(routine, excludeIds = new Set()) {
  const themed = routine && routine.themes && routine.themes.length
    ? routine.themes : null;

  // Build pool: actions not already done today
  const today = todayISO();
  const pool = allActionRefs((b, a) => !excludeIds.has(a.id))
    .map(ref => {
      const { book, action } = resolveRef(ref);
      let score = 0;
      if (themed && action.themes) {
        for (const t of themed) if (action.themes.includes(t)) score += 5;
      }
      // De-prioritize ones already tried today
      if ((action.triedDates || []).includes(today)) score -= 10;
      // Slight novelty bonus for never-tried
      if (!action.tried) score += 1;
      return { ref, score, action };
    });

  if (!pool.length) return null;

  // Top score band → deterministic pick by day-of-year for stability across reloads.
  pool.sort((a, b) => b.score - a.score);
  const top = pool[0].score;
  const band = pool.filter(p => p.score === top);
  const now = new Date();
  const doy = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
  return band[doy % band.length].ref;
}

function loadDayState() {
  try { return JSON.parse(localStorage.getItem(TODAY_KEY)) || null; } catch { return null; }
}
function saveDayState(s) { localStorage.setItem(TODAY_KEY, JSON.stringify(s)); }

export function getToday() {
  if (!books.length) return null;
  const today = todayISO();
  const routine = getRoutine();
  let state = loadDayState();

  // Carryover: if last shown day is past, and action wasn't tried that day, keep it.
  if (state && state.date !== today && state.ref) {
    const r = resolveRef(state.ref);
    const triedThen = r && (r.action.triedDates || []).includes(state.date);
    if (r && !triedThen) {
      state = { date: today, ref: state.ref, skipped: [], carriedFrom: state.date };
      saveDayState(state);
    } else {
      state = null;
    }
  }

  if (!state || state.date !== today) {
    const excluded = new Set();
    const ref = pickByThemes(routine, excluded);
    if (!ref) return null;
    state = { date: today, ref, skipped: [] };
    saveDayState(state);
  }

  const r = resolveRef(state.ref);
  if (!r) return null;
  const now = new Date();
  const doy = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
  return {
    ...r,
    dayOfYear: doy,
    routine,
    carriedFrom: state.carriedFrom || null,
  };
}

export function regenerateToday() {
  const state = loadDayState() || { date: todayISO(), skipped: [] };
  const excluded = new Set(state.skipped || []);
  if (state.ref) excluded.add(state.ref.actionId);
  const routine = getRoutine();
  const ref = pickByThemes(routine, excluded);
  if (!ref) return null;
  const next = { date: todayISO(), ref, skipped: state.skipped || [] };
  saveDayState(next);
  emit();
  return resolveRef(ref);
}

export function skipToday() {
  const state = loadDayState() || { date: todayISO(), skipped: [] };
  if (state.ref) {
    state.skipped = Array.from(new Set([...(state.skipped || []), state.ref.actionId]));
  }
  saveDayState(state);
  return regenerateToday();
}

// ---- stats ----------------------------------------------------------------
export function getStats() {
  let total = 0, tried = 0, sessions = 0;
  const days = new Set();
  for (const b of books) for (const a of b.actions) {
    total++;
    if (a.tried) tried++;
    for (const d of a.triedDates || []) { sessions++; days.add(d); }
  }
  return { books: books.length, total, tried, sessions, daysActive: days.size };
}

// ---- mutations ------------------------------------------------------------
export async function addBook(file, titleInput, authorInput) {
  const { text, numpages } = await readPdfText(file);
  const actions = extractActions(text || '');
  if (!actions.length) throw new Error('Could not extract actions from this PDF.');
  const title = (titleInput && titleInput.trim()) || guessTitle(file.name, text);
  const book = {
    id: uuid(),
    title: String(title).trim(),
    author: String((authorInput || '').trim()),
    pages: numpages || 0,
    uploadedAt: new Date().toISOString(),
    actions: actions.map((t, i) => ({
      id: uuid(), text: t, themes: [], position: i, tried: false, triedDates: [],
    })),
  };
  books = [book, ...books];
  saveBooks(books);
  emit();
  return book;
}

export function removeBook(id) {
  books = books.filter(b => b.id !== id);
  saveBooks(books);
  // If today's pick was from this book, clear so getToday() repicks.
  const state = loadDayState();
  if (state && state.ref && state.ref.bookId === id) {
    localStorage.removeItem(TODAY_KEY);
  }
  emit();
}

export function toggleTried(bookId, actionId, undo) {
  const book = books.find(b => b.id === bookId);
  if (!book) return;
  const action = book.actions.find(a => a.id === actionId);
  if (!action) return;
  const today = todayISO();
  if (undo) {
    action.triedDates = (action.triedDates || []).filter(d => d !== today);
    action.tried = action.triedDates.length > 0;
  } else {
    action.triedDates = Array.from(new Set([...(action.triedDates || []), today]));
    action.tried = true;
  }
  saveBooks(books);
  emit();
}
