// ===== DailyPage frontend =====
import { dayOfYear, formatDay, localDay } from './dates.js';
import { plural } from './text.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const state = {
  books: [],
  today: null,
  stats: null,
  selectedBookId: null,
  uploading: false,
};

// ---------- helpers ----------
function todayLong() {
  return new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}
function escapeHtml(s) {
  return String(s).replace(
    /[&<>"']/g,
    (m) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[m],
  );
}
function coverIndex(seed) {
  let h = 0;
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 6;
}
function toast(msg, kind = '') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast ' + kind;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    t.hidden = true;
  }, 3800);
}

async function api(path, opts = {}) {
  const res = await fetch(path, opts);
  if (!res.ok) {
    let msg = 'Request failed';
    try {
      const body = await res.json();
      msg = body.error || msg;
      // A 500 carries the id the server logged it under. The first 8
      // characters are enough to find it in the log.
      if (body.requestId) msg += `. Reference ${String(body.requestId).slice(0, 8)}`;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

// ---------- data load ----------
async function loadAll() {
  try {
    const [books, today, stats] = await Promise.all([
      api('/api/books'),
      api('/api/today'),
      api('/api/stats'),
    ]);
    state.books = books;
    state.today = today;
    state.stats = stats;
  } catch (e) {
    // Without this the page drew an empty shelf as if no books existed.
    toast(e.message, 'err');
  }
  renderAll();
}

// ---------- render ----------
function renderAll() {
  renderToday();
  renderShelf();
  renderStats();
  if (state.selectedBookId) renderBookDetail(state.selectedBookId);
}

function renderToday() {
  const heroEl = $('#hero-today');
  const dateEl = $('#today-date');
  const cardEl = $('#today-card');
  dateEl.textContent = todayLong();
  if (!state.today) {
    heroEl.innerHTML = '<p class="muted">Upload a book to see your first daily action.</p>';
    cardEl.innerHTML =
      '<div class="empty muted">Nothing on your shelf yet. Add a book below to get your first page.</div>';
    return;
  }
  const { book, action } = state.today;
  const shelfBook = state.books.find((b) => b.id === book.id);
  const actionCount = shelfBook ? shelfBook.actions.length : action.position + 1;
  const triedToday = (action.triedDates || []).includes(localDay());

  heroEl.innerHTML = `
    <div>${escapeHtml(truncate(action.text, 140))}</div>
    <span class="src">— from <em>${escapeHtml(book.title)}</em></span>
  `;

  const cvIdx = coverIndex(book.id);
  const dayNum = dayOfYear();

  cardEl.innerHTML = `
    <div class="pc-main">
      <div class="pc-kicker">Today — ${todayLong()}</div>
      <p class="pc-action"><span class="quote">“</span>${escapeHtml(action.text).replace(/\.$/, '')}<span class="quote">”</span></p>
      <div class="pc-meta">
        <div class="pc-attr">
          <div class="pc-cover cv-${cvIdx}"></div>
          <span>From <strong>${escapeHtml(book.title)}</strong>${book.author ? ' by ' + escapeHtml(book.author) : ''}</span>
        </div>
        <button class="try-btn ${triedToday ? 'done' : ''}" id="today-try" data-book="${book.id}" data-action="${action.id}">
          ${triedToday ? '✓ Tried today' : 'Mark as tried'}
        </button>
      </div>
    </div>
    <div class="pc-side">
      <div>
        <div class="pc-bignum">${String(dayNum).padStart(3, '0')}</div>
        <div class="pc-bignum-lbl">Day of year · No. ${(action.position || 0) + 1} of ${actionCount}</div>
      </div>
    </div>
  `;

  $('#today-try').addEventListener('click', onTryClick);
}

function truncate(s, n) {
  if (s.length <= n) return s;
  return s.slice(0, n - 1).trimEnd() + '…';
}

function renderShelf() {
  const grid = $('#shelf-grid');
  $('#shelf-count').textContent = plural(state.books.length, 'book');
  if (!state.books.length) {
    grid.innerHTML =
      '<div class="empty-shelf muted">Books you add will appear here as little spines on the shelf.</div>';
    return;
  }
  grid.innerHTML = state.books
    .map((b) => {
      const cv = coverIndex(b.id);
      const tried = b.actions.filter((a) => a.tried).length;
      const pct = (tried / b.actions.length) * 100;
      return `
      <article class="book-card" data-id="${b.id}">
        <div class="book-cover cv-${cv}">
          <div class="bc-tag">Daily Page · ${plural(b.actions.length, 'action')}</div>
          <div class="bc-title">${escapeHtml(truncate(b.title, 60))}</div>
        </div>
        <div class="bc-body">
          <div class="bc-author">${b.author ? escapeHtml(b.author) : '<span class="muted">Unknown author</span>'}</div>
          <div class="bc-chips">
            ${b.actions.map((a, i) => `<span class="bc-chip ${a.tried ? 'done' : ''}">${a.tried ? '✓' : ''} ${String(i + 1).padStart(2, '0')}</span>`).join('')}
          </div>
          <div class="bc-progress"><span style="width:${pct}%"></span></div>
          <div class="bc-foot">
            <span>${tried}/${b.actions.length} tried</span>
            <span>Open →</span>
          </div>
        </div>
      </article>
    `;
    })
    .join('');

  $$('.book-card').forEach((el) => {
    el.addEventListener('click', () => openBook(el.dataset.id));
  });
}

function renderStats() {
  const s = state.stats || { books: 0, total: 0, tried: 0, sessions: 0, daysActive: 0 };
  $('#f-books').textContent = s.books;
  $('#f-tried').textContent = s.tried;
  $('#f-days').textContent = s.daysActive;
  $('#f-total').textContent = s.total;
  $('#stats-pill').textContent = `${s.tried}/${s.total} tried · ${s.daysActive}d`;
}

function openBook(id) {
  state.selectedBookId = id;
  renderBookDetail(id);
  $('#book-detail').classList.remove('hidden');
  $('#book-detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderBookDetail(id) {
  const book = state.books.find((b) => b.id === id);
  if (!book) return;
  $('#bd-title').textContent = book.title;
  const cv = coverIndex(book.id);
  $('#bd-meta').innerHTML = `
    <div class="bm-cover cv-${cv}">
      <div class="bc-tag">Daily Page</div>
      <div class="bc-title">${escapeHtml(truncate(book.title, 40))}</div>
    </div>
    <div class="bm-info">
      <h3>${escapeHtml(book.title)}</h3>
      <div class="bm-author">${book.author ? escapeHtml(book.author) : 'Unknown author'}</div>
      <div class="bm-bits">
        ${plural(book.pages, 'page')}
        <span class="sep">·</span> Added ${formatDay(book.uploadedAt)}
        <span class="sep">·</span> ${book.actions.filter((a) => a.tried).length}/${book.actions.length} tried
      </div>
      <div class="bm-actions">
        <button class="link-btn" id="bd-remove" style="color: var(--ink-soft);">Remove from shelf</button>
      </div>
    </div>
  `;

  $('#bd-actions').innerHTML = book.actions
    .map(
      (a) => `
    <li class="action-card ${a.tried ? 'tried' : ''}" data-id="${a.id}">
      <p class="ac-text">${escapeHtml(a.text)}</p>
      <div class="ac-foot">
        <button class="try-btn ${a.tried ? 'done' : ''}" data-book="${book.id}" data-action="${a.id}">
          ${a.tried ? '✓ Tried' : 'Try this'}
        </button>
        <span class="ac-streak">${a.triedDates && a.triedDates.length ? a.triedDates.length + 'x · last ' + formatDay(a.triedDates[a.triedDates.length - 1]) : 'Not yet'}</span>
      </div>
    </li>
  `,
    )
    .join('');

  $$('.action-card .try-btn').forEach((b) => b.addEventListener('click', onTryClick));
  $('#bd-remove').addEventListener('click', async () => {
    if (!confirm(`Remove "${book.title}" from your shelf?`)) return;
    try {
      await api(`/api/books/${book.id}`, { method: 'DELETE' });
    } catch (err) {
      toast(err.message, 'err');
      return;
    }
    state.selectedBookId = null;
    $('#book-detail').classList.add('hidden');
    await loadAll();
    toast('Book removed from shelf.', 'ok');
  });
}

async function onTryClick(e) {
  const btn = e.currentTarget;
  const bookId = btn.dataset.book;
  const actionId = btn.dataset.action;
  const undo = btn.classList.contains('done');
  try {
    await api(`/api/books/${bookId}/actions/${actionId}/tried`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ undo }),
    });
    await loadAll();
    if (!undo) toast('Logged. Show up tomorrow and try the next one.', 'ok');
  } catch (e) {
    toast(e.message, 'err');
  }
}

// ---------- upload ----------
let pickedFile = null;
function setupUpload() {
  const input = $('#pdf-input');
  const dz = $('#dropzone');
  const form = $('#upload-form');
  const btn = $('#upload-btn');

  function setFile(f) {
    pickedFile = f;
    if (!f) {
      dz.classList.remove('has-file');
      dz.querySelector('.dz-text strong').textContent = 'Drop a PDF here';
      dz.querySelector('.dz-text span').textContent = 'or click to choose a file';
      btn.disabled = true;
      return;
    }
    dz.classList.add('has-file');
    dz.querySelector('.dz-text strong').textContent = f.name;
    const kb = (f.size / 1024).toFixed(0);
    const sz = kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB';
    dz.querySelector('.dz-text span').textContent = sz + ' · ready to extract';
    btn.disabled = false;
  }

  input.addEventListener('change', (e) => setFile(e.target.files[0] || null));

  ['dragenter', 'dragover'].forEach((ev) =>
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dz.classList.add('dragover');
    }),
  );
  ['dragleave', 'drop'].forEach((ev) =>
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dz.classList.remove('dragover');
    }),
  );
  dz.addEventListener('drop', (e) => {
    const f = e.dataTransfer.files[0];
    if (f && f.type === 'application/pdf') setFile(f);
    else toast('Only PDF files are supported.', 'err');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!pickedFile || state.uploading) return;
    state.uploading = true;
    btn.disabled = true;
    $('.btn-label', btn).textContent = 'Reading & extracting…';
    $('.btn-spinner', btn).hidden = false;

    const fd = new FormData();
    fd.append('pdf', pickedFile);
    fd.append('title', $('#in-title').value.trim());
    fd.append('author', $('#in-author').value.trim());

    try {
      const book = await api('/api/books', { method: 'POST', body: fd });
      toast(`Pulled ${plural(book.actions.length, 'action')} from "${book.title}".`, 'ok');
      $('#in-title').value = '';
      $('#in-author').value = '';
      setFile(null);
      await loadAll();
      openBook(book.id);
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      state.uploading = false;
      $('.btn-label', btn).textContent = 'Extract 5 actions';
      $('.btn-spinner', btn).hidden = true;
      btn.disabled = !pickedFile;
    }
  });
}

// ---------- nav ----------
function setupNav() {
  $$('.nav-link').forEach((a) => {
    a.addEventListener('click', () => {
      $$('.nav-link').forEach((x) => x.classList.remove('active'));
      a.classList.add('active');
    });
  });
  $('#bd-close').addEventListener('click', () => {
    state.selectedBookId = null;
    $('#book-detail').classList.add('hidden');
    $('#shelf').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

// ---------- boot ----------
document.addEventListener('DOMContentLoaded', () => {
  setupUpload();
  setupNav();
  loadAll();
});
