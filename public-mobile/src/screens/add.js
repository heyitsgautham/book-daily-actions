import { addBook } from '../state/store.js';
import { createHeader } from '../components/header.js';
import { toast } from '../components/toast.js';
import { tapHaptic } from '../services/util.js';
import { playSfx } from '../services/sfx.js';

export function AddScreen(_props, ctx) {
  const el = document.createElement('div');
  el.className = 'scr';
  const header = createHeader({ title: 'Add a book', eyebrow: 'PDF · ON-DEVICE' });
  const scroll = document.createElement('div');
  scroll.className = 'scr-scroll';
  el.appendChild(header.el);
  el.appendChild(scroll);
  header.bindScroll(scroll);

  let picked = null;
  let busy = false;

  scroll.innerHTML = `
    <label class="dropzone" id="dz">
      <span class="dz-ic">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
          stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 3v5h5M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/>
          <path d="M12 18v-6M9.5 14.5 12 12l2.5 2.5"/></svg>
      </span>
      <strong id="dz-strong">Pick a PDF</strong>
      <span id="dz-sub">tap to choose a file from your device</span>
      <input id="pdf-input" type="file" accept="application/pdf,.pdf" class="visually-hidden" />
    </label>
    <div class="form-field">
      <label for="in-title">Title <em>optional</em></label>
      <input id="in-title" type="text" placeholder="e.g. Atomic Habits" autocomplete="off" />
    </div>
    <div class="form-field">
      <label for="in-author">Author <em>optional</em></label>
      <input id="in-author" type="text" placeholder="e.g. James Clear" autocomplete="off" />
    </div>
    <button class="cta-lg" id="extract" disabled>
      <span class="cta-lbl">Extract 5 actions</span>
      <span class="cta-spin" hidden></span>
    </button>
    <p class="td-hint">Your PDF is read locally. Nothing leaves the phone.</p>
  `;

  const input = scroll.querySelector('#pdf-input');
  const dz = scroll.querySelector('#dz');
  const btn = scroll.querySelector('#extract');
  const strong = scroll.querySelector('#dz-strong');
  const sub = scroll.querySelector('#dz-sub');

  function setFile(f) {
    picked = f;
    if (!f) {
      dz.classList.remove('has-file');
      strong.textContent = 'Pick a PDF';
      sub.textContent = 'tap to choose a file from your device';
      btn.disabled = true;
      return;
    }
    dz.classList.add('has-file');
    strong.textContent = f.name;
    const kb = f.size / 1024;
    sub.textContent = (kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb.toFixed(0) + ' KB') + ' · ready';
    btn.disabled = false;
    tapHaptic('light');
  }

  input.addEventListener('change', e => setFile(e.target.files[0] || null));

  btn.addEventListener('click', async e => {
    e.preventDefault();
    if (!picked || busy) return;
    busy = true;
    btn.disabled = true;
    btn.querySelector('.cta-lbl').textContent = 'Reading & extracting…';
    btn.querySelector('.cta-spin').hidden = false;
    try {
      const book = await addBook(picked, scroll.querySelector('#in-title').value,
        scroll.querySelector('#in-author').value);
      tapHaptic('success'); playSfx('success');
      toast(`Pulled 5 actions from “${book.title}”.`, 'ok');
      scroll.querySelector('#in-title').value = '';
      scroll.querySelector('#in-author').value = '';
      setFile(null);
      ctx.nav.switchTab('library');
      setTimeout(() => ctx.nav.push('bookDetail', { id: book.id }), 280);
    } catch (err) {
      console.error(err);
      tapHaptic('error'); playSfx('error');
      toast(err.message || 'Failed to read PDF', 'err');
    } finally {
      busy = false;
      btn.querySelector('.cta-lbl').textContent = 'Extract 5 actions';
      btn.querySelector('.cta-spin').hidden = true;
      btn.disabled = !picked;
    }
  });

  return { el };
}
