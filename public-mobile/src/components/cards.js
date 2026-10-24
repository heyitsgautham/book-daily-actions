// Reusable card renderers
import { escapeHtml, coverIndex, truncate } from '../services/util.js';

function coverHTML(b) {
  const cv = coverIndex(b.id);
  const letter = escapeHtml((b.title || '?').slice(0, 1).toUpperCase());
  if (b.coverUrl) {
    return `<span class="br-cover has-img cv-${cv}" style="background-image:url('${escapeHtml(b.coverUrl)}')">${letter}</span>`;
  }
  return `<span class="br-cover cv-${cv}">${letter}</span>`;
}

export function bookCardHTML(b) {
  const sub = b.indexed ? `${b.chunks || 0} passages indexed` : 'Not indexed yet';
  return `
    <button class="book-row" data-id="${b.id}">
      ${coverHTML(b)}
      <span class="br-info">
        <span class="br-title">${escapeHtml(truncate(b.title, 42))}</span>
        <span class="br-author">${b.author ? escapeHtml(b.author) : 'Unknown author'}</span>
        <span class="br-meta">${sub} · ${b.pages || 0} pages</span>
      </span>
      <span class="br-chev">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>
      </span>
    </button>`;
}

// Plan item card (Today screen).
export function planItemHTML(item, book, idx) {
  const cv = coverIndex(book?.id || '');
  const letter = escapeHtml((book?.title || '?').slice(0, 1).toUpperCase());
  const coverThumb = book?.coverUrl
    ? `<span class="pi-cover has-img" style="background-image:url('${escapeHtml(book.coverUrl)}')">${letter}</span>`
    : `<span class="pi-cover cv-${cv}">${letter}</span>`;
  const status = item.status || 'pending';
  return `
    <li class="plan-item pi-${status}" data-id="${item.id}">
      <div class="pi-head">
        <span class="pi-num">${String(idx + 1).padStart(2, '0')}</span>
        ${item.carried ? '<span class="pi-tag carry">Postponed</span>' : ''}
        ${status === 'done' ? '<span class="pi-tag ok">Done</span>' : ''}
        ${status === 'skipped' ? '<span class="pi-tag muted">Skipped</span>' : ''}
      </div>
      <p class="pi-text">${escapeHtml(item.action)}</p>
      <div class="pi-src">
        ${coverThumb}
        <span class="pi-src-meta">
          <strong>${escapeHtml(book?.title || 'Unknown')}</strong>
          <em>p.${item.page}</em>
        </span>
        ${
          item.sourceQuote
            ? `
        <button class="pi-src-toggle" data-act="src" aria-expanded="false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"
            stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
          source
        </button>`
            : ''
        }
      </div>
      ${item.sourceQuote ? `<blockquote class="pi-quote" hidden>${escapeHtml(item.sourceQuote)}</blockquote>` : ''}
      <div class="pi-actions">
        <button class="pi-btn ok" data-act="done" title="Mark done">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"
            stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-12"/></svg>
        </button>
        <button class="pi-btn no" data-act="skip" title="Skip">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"
            stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
        <button class="pi-btn re" data-act="regen" title="Regenerate this">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M21 3v5h-5"/>
            <path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M3 21v-5h5"/></svg>
        </button>
        <button class="pi-btn fwd" data-act="postpone" title="Postpone to tomorrow">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </button>
      </div>
    </li>`;
}
