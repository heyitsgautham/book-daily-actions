import { getBook, removeBook, subscribe } from '../state/store.js';
import { createHeader } from '../components/header.js';
import { escapeHtml, coverIndex, fmtDate, tapHaptic } from '../services/util.js';
import { playSfx } from '../services/sfx.js';
import { toast } from '../components/toast.js';

export function BookDetailScreen(props, ctx) {
  const el = document.createElement('div');
  el.className = 'scr';
  const header = createHeader({ title: 'Book', onBack: () => ctx.nav.pop() });
  const scroll = document.createElement('div');
  scroll.className = 'scr-scroll';
  el.appendChild(header.el);
  el.appendChild(scroll);
  header.bindScroll(scroll);

  function render() {
    const book = getBook(props.id);
    if (!book) {
      ctx.nav.pop();
      return;
    }
    header.el.querySelector('.scr-title').textContent = book.title;
    header.el.querySelector('.scr-bar-title').textContent = book.title;
    const cv = coverIndex(book.id);
    const letter = escapeHtml((book.title || '?').slice(0, 1).toUpperCase());
    const coverEl = book.coverUrl
      ? `<div class="bd-cover has-img" style="background-image:url('${escapeHtml(book.coverUrl)}')">${letter}</div>`
      : `<div class="bd-cover cv-${cv}">${letter}</div>`;
    scroll.innerHTML = `
      <div class="bd-hero">
        ${coverEl}
        <div class="bd-meta">
          <h2>${escapeHtml(book.title)}</h2>
          <div class="bd-author">${book.author ? escapeHtml(book.author) : 'Unknown author'}</div>
          <div class="bd-bits">${book.pages || 0} pages · ${book.chunks || 0} indexed passages</div>
          <div class="bd-bits">Added ${fmtDate(book.addedAt)}</div>
        </div>
      </div>
      <div class="bd-info">
        <p>Today's actions are drawn from this book's passages alongside the rest of your library. Open the Today tab to see what's queued.</p>
      </div>
      <button class="danger-btn" id="bd-remove">Remove from library</button>
    `;
    scroll.querySelector('#bd-remove').addEventListener('click', async () => {
      if (!confirm(`Remove "${book.title}" from your library?`)) return;
      await removeBook(book.id);
      playSfx('tap');
      tapHaptic('light');
      toast('Book removed.', 'ok');
      ctx.nav.pop();
    });
  }

  const unsub = subscribe(render);
  render();
  return { el, onShow: render, onDestroy: unsub };
}
