import { getBooks, subscribe } from '../state/store.js';
import { createHeader } from '../components/header.js';
import { bookCardHTML } from '../components/cards.js';
import { tapHaptic } from '../services/util.js';

export function LibraryScreen(_props, ctx) {
  const el = document.createElement('div');
  el.className = 'scr';
  const header = createHeader({ title: 'Library', eyebrow: 'YOUR SHELF' });
  const scroll = document.createElement('div');
  scroll.className = 'scr-scroll';
  el.appendChild(header.el);
  el.appendChild(scroll);
  header.bindScroll(scroll);

  function render() {
    const books = getBooks();
    if (!books.length) {
      scroll.innerHTML = `
        <div class="empty-state">
          <div class="es-ic">📚</div>
          <h3>No books yet</h3>
          <p>Books you add show up here. Open one to see what's indexed.</p>
          <button class="cta-md" id="lib-add">Add a book</button>
        </div>`;
      scroll.querySelector('#lib-add').addEventListener('click', () => ctx.nav.switchTab('add'));
      return;
    }
    scroll.innerHTML = `<div class="book-list">${books.map(bookCardHTML).join('')}</div>`;
    scroll.querySelectorAll('.book-row').forEach((row) => {
      row.addEventListener('click', () => {
        tapHaptic('light');
        ctx.nav.push('bookDetail', { id: row.dataset.id });
      });
    });
  }

  const unsub = subscribe(render);
  render();
  return { el, onShow: render, onDestroy: unsub };
}
