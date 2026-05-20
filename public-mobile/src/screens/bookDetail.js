import { getBook, toggleTried, removeBook, subscribe } from '../state/store.js';
import { createHeader } from '../components/header.js';
import { actionCardHTML } from '../components/cards.js';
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
    if (!book) { ctx.nav.pop(); return; }
    header.el.querySelector('.scr-title').textContent = book.title;
    header.el.querySelector('.scr-bar-title').textContent = book.title;
    const cv = coverIndex(book.id);
    const tried = book.actions.filter(a => a.tried).length;
    scroll.innerHTML = `
      <div class="bd-hero">
        <div class="bd-cover cv-${cv}">${escapeHtml(book.title.slice(0,1).toUpperCase())}</div>
        <div class="bd-meta">
          <h2>${escapeHtml(book.title)}</h2>
          <div class="bd-author">${book.author ? escapeHtml(book.author) : 'Unknown author'}</div>
          <div class="bd-bits">${book.pages} pages · added ${fmtDate(book.uploadedAt)}</div>
          <div class="bd-prog"><span style="width:${(tried/book.actions.length)*100}%"></span></div>
          <div class="bd-prog-lbl">${tried} of ${book.actions.length} actions tried</div>
        </div>
      </div>
      <div class="bd-sec">Five things to try</div>
      <ul class="act-list">
        ${book.actions.map((a, i) => actionCardHTML(a, book.id, i)).join('')}
      </ul>
      <button class="danger-btn" id="bd-remove">Remove from library</button>
    `;
    scroll.querySelectorAll('.pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const undo = btn.classList.contains('pill-done');
        tapHaptic(undo ? 'light' : 'success');
        playSfx(undo ? 'tap' : 'success');
        toggleTried(btn.dataset.book, btn.dataset.action, undo);
        if (!undo) toast('Marked as tried.', 'ok');
      });
    });
    scroll.querySelector('#bd-remove').addEventListener('click', () => {
      if (!confirm(`Remove “${book.title}” from your library?`)) return;
      removeBook(book.id);
      toast('Book removed.', 'ok');
      ctx.nav.pop();
    });
  }

  const unsub = subscribe(render);
  render();
  return { el, onShow: render, onDestroy: unsub };
}
