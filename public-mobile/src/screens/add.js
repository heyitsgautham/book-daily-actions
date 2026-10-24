import { addBook } from '../state/store.js';
import { hasApiKey } from '../services/gemini.js';
import { createHeader } from '../components/header.js';
import { toast } from '../components/toast.js';
import { tapHaptic } from '../services/util.js';
import { playSfx } from '../services/sfx.js';

const PHASE_LABEL = {
  read: 'Reading PDF',
  chunk: 'Chunking',
  embed: 'Embedding passages',
  done: 'Done',
};

export function AddScreen(_props, ctx) {
  const el = document.createElement('div');
  el.className = 'scr';
  const header = createHeader({ title: 'Add a book', eyebrow: 'PDF · INDEX' });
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
      <span class="cta-lbl">Index this book</span>
      <span class="cta-spin" hidden></span>
    </button>
    <div class="add-progress" id="prog" hidden>
      <div class="ap-bar"><span id="ap-fill"></span></div>
      <div class="ap-lbl" id="ap-lbl">…</div>
    </div>
    <p class="td-hint">PDFs are read on device. Passages are embedded via your Gemini key, then stored locally.</p>
  `;

  const input = scroll.querySelector('#pdf-input');
  const dz = scroll.querySelector('#dz');
  const btn = scroll.querySelector('#extract');
  const strong = scroll.querySelector('#dz-strong');
  const sub = scroll.querySelector('#dz-sub');
  const prog = scroll.querySelector('#prog');
  const fill = scroll.querySelector('#ap-fill');
  const lbl = scroll.querySelector('#ap-lbl');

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
    sub.textContent =
      (kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb.toFixed(0) + ' KB') + ' · ready';
    btn.disabled = false;
    tapHaptic('light');
  }

  input.addEventListener('change', (e) => setFile(e.target.files[0] || null));

  btn.addEventListener('click', async (e) => {
    e.preventDefault();
    if (!picked || busy) return;
    if (!hasApiKey()) {
      toast('Add a Gemini key in Profile first.', 'err');
      playSfx('error');
      ctx.nav.switchTab('profile');
      return;
    }
    busy = true;
    btn.disabled = true;
    btn.querySelector('.cta-lbl').textContent = 'Working…';
    btn.querySelector('.cta-spin').hidden = false;
    prog.hidden = false;
    try {
      const book = await addBook(
        picked,
        scroll.querySelector('#in-title').value,
        scroll.querySelector('#in-author').value,
        ({ phase, pct }) => {
          const base = { read: 0, chunk: 0.45, embed: 0.5, done: 1 }[phase] || 0;
          const span = { read: 0.45, chunk: 0.05, embed: 0.5, done: 0 }[phase] || 0;
          const p = Math.min(1, base + span * (pct || 0));
          fill.style.width = (p * 100).toFixed(1) + '%';
          lbl.textContent = `${PHASE_LABEL[phase] || phase}… ${Math.round(p * 100)}%`;
        },
      );
      tapHaptic('success');
      playSfx('success');
      toast(`Indexed "${book.title}".`, 'ok');
      scroll.querySelector('#in-title').value = '';
      scroll.querySelector('#in-author').value = '';
      setFile(null);
      ctx.nav.switchTab('today');
    } catch (err) {
      console.error(err);
      tapHaptic('error');
      playSfx('error');
      toast(err.message || 'Failed to index PDF', 'err');
    } finally {
      busy = false;
      btn.querySelector('.cta-lbl').textContent = 'Index this book';
      btn.querySelector('.cta-spin').hidden = true;
      btn.disabled = !picked;
      prog.hidden = true;
      fill.style.width = '0%';
    }
  });

  return { el };
}
