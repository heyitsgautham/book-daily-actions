// Central app state with pub/sub. RAG era.
// - Books carry { id, title, author, pages, coverUrl, indexed }
// - Daily plan = 5 items, each grounded in a stored chunk.
// - Routine = { date, transcript } collected via voice on morning open.

import { loadBooks, saveBooks, uuid } from '../services/storage.js';
import { readPdfPages, guessTitle } from '../services/pdf.js';
import { chunkPages } from '../services/chunker.js';
import { embedBatch, hasApiKey } from '../services/gemini.js';
import { putChunks, deleteByBook, countByBook } from '../services/vectorStore.js';
import { buildDailyPlan } from '../services/rag.js';
import { fetchCoverUrl, resolveStoredCover } from '../services/covers.js';
import { listSeeds, loadSeed } from '../services/seeds.js';
import { updateWidget, drainWidgetDoneQueue } from '../services/widget.js';
import { localDay } from '../services/util.js';
import {
  ACTIONS_PER_DAY_RANGE,
  getActionsPerDay,
  saveActionsPerDay,
} from '../services/actionsPerDay.js';
import { rescheduleNotify } from '../services/notify.js';

const PLAN_KEY = 'dailypage:plan:v2';
const ROUTINE_KEY = 'dailypage:routine:v2';
export { ACTIONS_PER_DAY_RANGE, getActionsPerDay };

// The morning notification names the count, so re-arm it with the new text.
export function setActionsPerDay(n) {
  const v = saveActionsPerDay(n);
  emit();
  rescheduleNotify();
  return v;
}

const listeners = new Set();
let books = loadBooks();

// Keep stored cover paths in step with the covers that ship in assets/covers/.
// Idempotent, so it runs on every launch.
(function backfillCovers() {
  let dirty = false;
  for (const b of books) {
    const next = resolveStoredCover(b.title, b.coverUrl);
    if (next !== b.coverUrl) {
      b.coverUrl = next;
      dirty = true;
    }
  }
  if (dirty) saveBooks(books);
  // A book whose cover lookup failed earlier (offline, Open Library down) has
  // no cover and no cache entry, so ask again in the background. Books that
  // Open Library has no cover for are cached and answer without a request.
  for (const b of books) {
    if (!b.coverUrl && b.title) attachCover(b.id, b.title, b.author);
  }
})();

function emit() {
  for (const fn of listeners) fn();
}
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getBooks() {
  return books;
}
export function getBook(id) {
  return books.find((b) => b.id === id) || null;
}
export function hasIndexedBooks() {
  return books.some((b) => b.indexed);
}

// ---- routine --------------------------------------------------------------
function todayISO() {
  return localDay();
}

export function getRoutine() {
  try {
    const r = JSON.parse(localStorage.getItem(ROUTINE_KEY));
    if (!r || r.date !== todayISO()) return null;
    return r;
  } catch {
    return null;
  }
}
export function setRoutine(transcript) {
  const r = { date: todayISO(), transcript: String(transcript || '').trim() };
  localStorage.setItem(ROUTINE_KEY, JSON.stringify(r));
  // Today's plan is rebuilt around the new routine, but the actions carried
  // over from yesterday stay in it. A plan from an earlier day is left for
  // getPlanShell to carry from and log.
  const plan = loadPlan();
  if (plan && plan.date === todayISO()) {
    const carried = (plan.items || []).filter((it) => it.carried);
    if (carried.length) localStorage.setItem(PLAN_KEY, JSON.stringify({ ...plan, items: carried }));
    else localStorage.removeItem(PLAN_KEY);
  }
  emit();
  return r;
}
export function clearRoutine() {
  localStorage.removeItem(ROUTINE_KEY);
  emit();
}

// ---- plan -----------------------------------------------------------------
function loadPlan() {
  try {
    return JSON.parse(localStorage.getItem(PLAN_KEY)) || null;
  } catch {
    return null;
  }
}
function savePlan(p) {
  // Only one plan is stored. Before a new day's plan replaces it, log the old
  // one, since the app may have stayed open in the background past midnight
  // and never run the launch-time rollup.
  const prev = loadPlan();
  if (prev && prev.date !== p.date) logPlan(prev);
  localStorage.setItem(PLAN_KEY, JSON.stringify(p));
  syncWidget();
}

// Mirror every plan item — with its current status — into the home-screen
// widget. The widget shows the full set so progress is visible, with done /
// skipped / postponed cards visually muted.
export function syncWidget() {
  const p = loadPlan();
  if (!p || p.date !== todayISO() || !p.items || !p.items.length) {
    updateWidget({ hasPlan: false, items: [] });
    return;
  }
  const items = p.items.map((it) => {
    const book = getBook(it.bookId);
    return {
      id: it.id,
      action: it.action,
      book: (book && book.title) || '',
      status: it.status || 'pending',
    };
  });
  updateWidget({ hasPlan: true, items });
}

// Apply any tick taps the user made on the widget while the app was closed.
// Each id in the queue represents one toggle (pending ↔ done). Native already
// deduplicates even taps to zero, so applying each id once is correct.
export async function applyWidgetDoneQueue() {
  const ids = await drainWidgetDoneQueue();
  if (!ids.length) return;
  const plan = loadPlan();
  if (!plan || plan.date !== todayISO()) return;
  let dirty = false;
  for (const id of ids) {
    const it = plan.items.find((x) => x.id === id);
    if (!it) continue;
    it.status = it.status === 'done' ? 'pending' : 'done';
    dirty = true;
  }
  if (dirty) savePlan(plan);
}

// Returns the current plan if today's; otherwise carries over any postponed items
// from yesterday into a new shell with status='postponed' and date=today.
export function getPlanShell() {
  const today = todayISO();
  const p = loadPlan();
  if (p && p.date === today) return p;
  if (p && p.date !== today) {
    const carried = (p.items || [])
      .filter((it) => it.status === 'postponed' && (it.postponeCount || 0) < 2)
      .map((it) => ({
        ...it,
        status: 'pending',
        carried: true,
        postponeCount: (it.postponeCount || 0) + 1,
      }));
    if (carried.length) {
      const shell = { date: today, items: carried, transcript: '' };
      savePlan(shell);
      return shell;
    }
  }
  return null;
}

export async function generateTodayPlan({ surprise = false } = {}) {
  if (!hasApiKey()) throw new Error('Gemini API key not set. Open Profile → Settings.');
  if (!hasIndexedBooks()) throw new Error('No indexed books yet. Add a book first.');

  const routine = getRoutine();
  const transcript = surprise ? '' : routine?.transcript || '';
  const shell = getPlanShell();
  const carried = shell?.items?.filter((it) => it.carried) || [];
  const target = getActionsPerDay();
  const remaining = target - carried.length;

  if (remaining <= 0) {
    return shell;
  }
  const scope = books.filter((b) => b.indexed).map((b) => b.id);
  const built = await buildDailyPlan({
    routineTranscript: transcript,
    scopeBookIds: scope,
    count: remaining,
  });

  const fresh = built.items.map((it) => ({
    id: uuid(),
    action: it.action,
    bookId: it.bookId,
    page: it.page,
    chunkId: it.chunkId,
    sourceQuote: it.sourceQuote,
    status: 'pending',
    postponeCount: 0,
  }));

  const plan = {
    date: todayISO(),
    transcript: built.transcript,
    items: [...carried, ...fresh],
  };
  savePlan(plan);
  emit();
  return plan;
}

export function setPlanItemStatus(itemId, status) {
  const plan = loadPlan();
  if (!plan) return;
  const it = plan.items.find((x) => x.id === itemId);
  if (!it) return;
  it.status = status;
  savePlan(plan);
  emit();
}

export async function regenPlanItem(itemId) {
  if (!hasApiKey()) throw new Error('Gemini API key not set.');
  const plan = loadPlan();
  if (!plan) return;
  const it = plan.items.find((x) => x.id === itemId);
  if (!it) return;
  const exclude = new Set(plan.items.map((x) => x.chunkId).filter(Boolean));
  const built = await buildDailyPlan({
    routineTranscript: plan.transcript,
    scopeBookIds: books.filter((b) => b.indexed).map((b) => b.id),
    excludeChunkIds: exclude,
    count: 1,
  });
  const fresh = built.items[0];
  if (!fresh) return;
  Object.assign(it, {
    action: fresh.action,
    bookId: fresh.bookId,
    page: fresh.page,
    chunkId: fresh.chunkId,
    sourceQuote: fresh.sourceQuote,
    status: 'pending',
  });
  savePlan(plan);
  emit();
}

// ---- stats ----------------------------------------------------------------
export function getStats() {
  const indexedBooks = books.filter((b) => b.indexed).length;
  // Walk all stored plans? We only keep today's. Use a rolling counter instead.
  const log = JSON.parse(localStorage.getItem('dailypage:log:v1') || '{}');
  let done = 0,
    skipped = 0,
    postponed = 0;
  for (const k of Object.keys(log)) {
    done += log[k].done || 0;
    skipped += log[k].skipped || 0;
    postponed += log[k].postponed || 0;
  }
  // Fold in the stored plan unless its day is already rolled up into the log.
  // After midnight the plan stays yesterday's until a new one is made, and
  // rollupYesterdayIfNeeded has by then copied its counts into the log.
  const p = loadPlan();
  if (p && !log[p.date]) {
    for (const it of p.items) {
      if (it.status === 'done') done++;
      else if (it.status === 'skipped') skipped++;
      else if (it.status === 'postponed') postponed++;
    }
  }
  return { books: indexedBooks, done, skipped, postponed, daysActive: Object.keys(log).length };
}

// Consecutive-day streak. A day counts if >= 1 action was marked done.
// Grace: at most one missed day is forgiven per trailing 7 days, so the
// streak survives a single slip without resetting to zero.
export function getStreak() {
  const log = JSON.parse(localStorage.getItem('dailypage:log:v1') || '{}');
  const active = new Set();
  for (const [d, v] of Object.entries(log)) if ((v.done || 0) > 0) active.add(d);
  const today = todayISO();
  const p = loadPlan();
  if (p && p.date === today && p.items.some((it) => it.status === 'done')) active.add(today);

  let streak = 0;
  let graceUsed = false;
  let lastMiss = -99;
  let pendingGrace = false;
  // Today still in progress shouldn't break a live streak — start at yesterday.
  const start = active.has(today) ? 0 : 1;
  for (let i = start; i < 400; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = localDay(d);
    if (active.has(iso)) {
      streak++;
      // A forgiven miss only counts as grace if the streak continued past it.
      if (pendingGrace) {
        graceUsed = true;
        pendingGrace = false;
      }
      continue;
    }
    if (i - lastMiss >= 7) {
      lastMiss = i;
      pendingGrace = true;
      continue;
    }
    break;
  }
  return { streak, graceUsed };
}

// Persist counters when leaving a day. Called by app boot when we detect a day rollover.
export function rollupYesterdayIfNeeded() {
  const p = loadPlan();
  if (!p || p.date === todayISO()) return;
  logPlan(p);
}

// Records a finished day's counts under its date. Idempotent.
function logPlan(p) {
  const log = JSON.parse(localStorage.getItem('dailypage:log:v1') || '{}');
  const bucket = { done: 0, skipped: 0, postponed: 0 };
  for (const it of p.items) {
    if (it.status === 'done') bucket.done++;
    else if (it.status === 'skipped') bucket.skipped++;
    else if (it.status === 'postponed') bucket.postponed++;
  }
  log[p.date] = bucket;
  localStorage.setItem('dailypage:log:v1', JSON.stringify(log));
}

// ---- book mutations -------------------------------------------------------
export async function addBook(file, titleInput, authorInput, onProgress) {
  if (!hasApiKey()) throw new Error('Gemini API key not set. Open Profile → Settings.');
  onProgress?.({ phase: 'read', pct: 0 });
  const { pages, numpages } = await readPdfPages(file, ({ page, total }) => {
    onProgress?.({ phase: 'read', pct: page / total });
  });
  onProgress?.({ phase: 'chunk', pct: 0 });
  const chunks = chunkPages(pages, { size: 800, overlap: 200 });
  if (!chunks.length) throw new Error('Could not extract text from this PDF.');

  onProgress?.({ phase: 'embed', pct: 0 });
  const embeddings = await embedBatch(
    chunks.map((c) => c.text),
    'RETRIEVAL_DOCUMENT',
    ({ done, total }) => onProgress?.({ phase: 'embed', pct: done / total }),
  );

  const title = (titleInput && titleInput.trim()) || guessTitle(file.name, pages[0]?.text || '');
  const author = String((authorInput || '').trim());
  const bookId = uuid();
  await putChunks(bookId, chunks, embeddings);

  const book = {
    id: bookId,
    title: title.trim(),
    author,
    pages: numpages || 0,
    chunks: chunks.length,
    coverUrl: '',
    indexed: true,
    addedAt: new Date().toISOString(),
  };
  books = [book, ...books];
  saveBooks(books);
  onProgress?.({ phase: 'done', pct: 1 });
  emit();
  // The book is usable now. Its cover arrives whenever Open Library answers,
  // so a slow network never holds up the add.
  attachCover(bookId, title, author);
  return book;
}

function attachCover(bookId, title, author) {
  fetchCoverUrl(title, author)
    .then((coverUrl) => {
      if (!coverUrl) return;
      const book = getBook(bookId);
      if (!book) return; // removed while the lookup was in flight
      books = books.map((b) => (b.id === bookId ? { ...b, coverUrl } : b));
      saveBooks(books);
      emit();
    })
    .catch(() => {});
}

// Install a prebuilt seed book — no Gemini call. Idempotent on slug.
export async function addSeedBook(slug, onProgress) {
  if (books.some((b) => b.seedSlug === slug)) return books.find((b) => b.seedSlug === slug);
  onProgress?.({ phase: 'fetch', pct: 0 });
  const manifest = await listSeeds();
  const meta = manifest.books.find((b) => b.slug === slug);
  if (!meta) throw new Error(`Unknown seed: ${slug}`);
  const seed = await loadSeed(meta.seedPath, manifest.dim);
  onProgress?.({ phase: 'index', pct: 0.5 });
  const bookId = uuid();
  await putChunks(bookId, seed.chunks, seed.vectors);
  const book = {
    id: bookId,
    title: seed.title,
    author: seed.author,
    pages: seed.pages,
    chunks: seed.chunks.length,
    coverUrl: seed.coverPath,
    indexed: true,
    seedSlug: slug,
    addedAt: new Date().toISOString(),
  };
  books = [book, ...books];
  saveBooks(books);
  onProgress?.({ phase: 'done', pct: 1 });
  emit();
  return book;
}

export async function removeBook(id) {
  await deleteByBook(id);
  books = books.filter((b) => b.id !== id);
  saveBooks(books);
  // If today's plan references this book, drop affected items.
  const p = loadPlan();
  if (p) {
    p.items = p.items.filter((it) => it.bookId !== id);
    savePlan(p);
  }
  emit();
}

export async function chunkCountFor(id) {
  return countByBook(id);
}
