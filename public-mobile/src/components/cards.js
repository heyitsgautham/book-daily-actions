// Reusable card renderers
import { escapeHtml, coverIndex, truncate, fmtDate } from '../services/util.js';

export function bookCardHTML(b) {
  const cv = coverIndex(b.id);
  const tried = b.actions.filter(a => a.tried).length;
  const pct = (tried / b.actions.length) * 100;
  return `
    <button class="book-row" data-id="${b.id}">
      <span class="br-cover cv-${cv}">${escapeHtml(b.title.slice(0, 1).toUpperCase())}</span>
      <span class="br-info">
        <span class="br-title">${escapeHtml(truncate(b.title, 42))}</span>
        <span class="br-author">${b.author ? escapeHtml(b.author) : 'Unknown author'}</span>
        <span class="br-bar"><span style="width:${pct}%"></span></span>
        <span class="br-meta">${tried}/${b.actions.length} tried</span>
      </span>
      <span class="br-chev">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>
      </span>
    </button>`;
}

export function actionCardHTML(a, bookId, idx) {
  const streak = a.triedDates && a.triedDates.length
    ? `${a.triedDates.length}× · last ${fmtDate(a.triedDates[a.triedDates.length - 1])}`
    : 'Not yet';
  return `
    <li class="act ${a.tried ? 'is-tried' : ''}" data-id="${a.id}">
      <div class="act-num">${String(idx + 1).padStart(2, '0')}</div>
      <p class="act-text">${escapeHtml(a.text)}</p>
      <div class="act-foot">
        <button class="pill ${a.tried ? 'pill-done' : ''}" data-book="${bookId}" data-action="${a.id}">
          ${a.tried ? '✓ Tried' : 'Try this'}
        </button>
        <span class="act-streak">${streak}</span>
      </div>
    </li>`;
}
