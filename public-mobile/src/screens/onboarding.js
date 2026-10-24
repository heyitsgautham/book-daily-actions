// First-launch onboarding overlay. Mounted by app.js boot above #screen-host,
// blocks the tab bar until completed. 4 steps: welcome → key → pick → done.
// Persistence: localStorage 'dailypage:onboarded:v1'.
// Design rationale: docs/research/ONBOARDING.md.

import { setApiKey, getApiKey } from '../services/gemini.js';
import { listSeeds } from '../services/seeds.js';
import { addSeedBook } from '../state/store.js';
import { playSfx } from '../services/sfx.js';
import { tapHaptic, escapeHtml } from '../services/util.js';
import { toast } from '../components/toast.js';

const FLAG = 'dailypage:onboarded:v1';

export function isOnboarded() {
  return !!localStorage.getItem(FLAG);
}
function markOnboarded(payload) {
  localStorage.setItem(FLAG, JSON.stringify({ at: new Date().toISOString(), ...payload }));
}

// Overlay lifecycle. onDone({ jumpTo: 'add' | null }) called when user finishes.
export function mountOnboarding({ onDone }) {
  const overlay = document.createElement('div');
  overlay.className = 'onb-overlay';
  document.body.appendChild(overlay);

  let step = 0;
  const STEPS = 4;
  const state = {
    key: getApiKey() || '',
    selected: new Set(),
    manifest: null,
    installing: false,
  };

  function progress() {
    return Array.from(
      { length: STEPS },
      (_, i) => `<span class="onb-dot ${i <= step ? 'is-on' : ''}"></span>`,
    ).join('');
  }

  function finish({ jumpTo = null } = {}) {
    markOnboarded({ books: Array.from(state.selected) });
    overlay.classList.add('onb-leave');
    setTimeout(() => {
      overlay.remove();
      onDone?.({ jumpTo });
    }, 240);
  }

  function go(n) {
    step = n;
    playSfx('tab');
    tapHaptic('light');
    render();
  }

  function renderWelcome() {
    overlay.innerHTML = `
      <div class="onb-step">
        <div class="onb-progress">${progress()}</div>
        <div class="onb-body onb-center">
          <div class="onb-mark">DP</div>
          <h1 class="onb-h1">DailyPage</h1>
          <p class="onb-lead">Turn your books into <em>5 small actions</em> every morning.</p>
        </div>
        <div class="onb-foot">
          <button class="cta-lg" id="onb-next">Get started</button>
        </div>
      </div>`;
    overlay.querySelector('#onb-next').addEventListener('click', () => go(1));
  }

  function renderKey() {
    const k = state.key;
    overlay.innerHTML = `
      <div class="onb-step">
        <div class="onb-progress">${progress()}</div>
        <div class="onb-body">
          <div class="onb-eyebrow">STEP 2 · YOUR KEY</div>
          <h2 class="onb-h2">Bring a Gemini key</h2>
          <p class="onb-sub">DailyPage uses Gemini to embed your books and write each morning's actions. The free tier covers daily use. You can skip this and paste one later in Profile.</p>
          <div class="key-row" style="margin-top:18px">
            <input id="onb-key" type="password" placeholder="AIza…" value="${escapeHtml(k)}"
              autocomplete="off" spellcheck="false" />
          </div>
          <p class="onb-hint">Get a free key at <strong>aistudio.google.com/apikey</strong></p>
        </div>
        <div class="onb-foot onb-foot-row">
          <button class="text-btn" id="onb-back">← Back</button>
          <button class="text-btn" id="onb-skip">Skip</button>
          <button class="cta-md" id="onb-next">Continue →</button>
        </div>
      </div>`;
    const input = overlay.querySelector('#onb-key');
    overlay.querySelector('#onb-back').addEventListener('click', () => go(0));
    overlay.querySelector('#onb-skip').addEventListener('click', () => go(2));
    overlay.querySelector('#onb-next').addEventListener('click', () => {
      const v = input.value.trim();
      if (!v) {
        go(2);
        return;
      }
      if (!/^AIza[\w-]{20,}$/.test(v)) {
        toast("That doesn't look like a Gemini key.", 'err');
        playSfx('error');
        return;
      }
      setApiKey(v);
      state.key = v;
      go(2);
    });
    setTimeout(() => input.focus(), 50);
  }

  async function renderPick() {
    if (!state.manifest) {
      overlay.innerHTML = `
        <div class="onb-step">
          <div class="onb-progress">${progress()}</div>
          <div class="onb-body onb-center">
            <div class="spinner-lg"></div>
            <p class="onb-hint" style="margin-top:18px">Loading shelf…</p>
          </div>
        </div>`;
      try {
        state.manifest = await listSeeds();
      } catch (e) {
        overlay.innerHTML = `
          <div class="onb-step">
            <div class="onb-progress">${progress()}</div>
            <div class="onb-body">
              <h2 class="onb-h2">Couldn't load the starter shelf.</h2>
              <p class="onb-sub">${escapeHtml(String(e.message || e))}</p>
            </div>
            <div class="onb-foot onb-foot-row">
              <button class="text-btn" id="onb-back">← Back</button>
              <button class="cta-md" id="onb-skip">Skip</button>
            </div>
          </div>`;
        overlay.querySelector('#onb-back').addEventListener('click', () => go(1));
        overlay.querySelector('#onb-skip').addEventListener('click', () => go(3));
        return;
      }
    }
    const books = state.manifest.books;
    if (!state.selected.size) {
      // default: preselect Atomic Habits + Art of War (smallest + most popular)
      ['atomic-habits', 'art-of-war'].forEach((s) => state.selected.add(s));
    }
    const count = state.selected.size;
    const allOn = count === books.length;
    overlay.innerHTML = `
      <div class="onb-step">
        <div class="onb-progress">${progress()}</div>
        <div class="onb-body onb-pick">
          <div class="onb-eyebrow">STEP 3 · YOUR SHELF</div>
          <h2 class="onb-h2">Pick a few books to start</h2>
          <p class="onb-sub">These are prebuilt — they install in a second, no PDFs to upload. Your own PDFs can be added anytime.</p>
          <div class="onb-pick-tools">
            <button class="chip-btn" id="onb-all">${allOn ? 'Clear all' : 'Select all'}</button>
          </div>
          <ul class="onb-list">
            ${books
              .map((b) => {
                const on = state.selected.has(b.slug);
                return `
                <li class="onb-row ${on ? 'is-on' : ''}" data-slug="${b.slug}">
                  <div class="onb-cover" style="background-image:url('${b.coverPath}')"></div>
                  <div class="onb-meta">
                    <div class="onb-title">${escapeHtml(b.title)}</div>
                    <div class="onb-author">${escapeHtml(b.author)} · ${b.chunkCount} passages</div>
                  </div>
                  <div class="onb-check" aria-checked="${on}">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                  </div>
                </li>`;
              })
              .join('')}
          </ul>
        </div>
        <div class="onb-foot onb-foot-row">
          <button class="text-btn" id="onb-back">← Back</button>
          <button class="text-btn" id="onb-own">Add my own PDF →</button>
          <button class="cta-md" id="onb-install" ${state.installing ? 'disabled' : ''}>
            ${
              state.installing
                ? `<span class="cta-spin"></span> Installing…`
                : count
                  ? `Install (${count}) →`
                  : 'Skip'
            }
          </button>
        </div>
      </div>`;

    overlay.querySelectorAll('.onb-row').forEach((row) => {
      row.addEventListener('click', () => {
        const s = row.dataset.slug;
        if (state.selected.has(s)) state.selected.delete(s);
        else state.selected.add(s);
        playSfx('tap');
        tapHaptic('light');
        renderPick();
      });
    });
    overlay.querySelector('#onb-all').addEventListener('click', () => {
      if (allOn) state.selected.clear();
      else books.forEach((b) => state.selected.add(b.slug));
      playSfx('toggle');
      tapHaptic('light');
      renderPick();
    });
    overlay.querySelector('#onb-back').addEventListener('click', () => go(1));
    overlay.querySelector('#onb-own').addEventListener('click', () => finish({ jumpTo: 'add' }));
    overlay.querySelector('#onb-install').addEventListener('click', async () => {
      if (state.installing) return;
      if (!state.selected.size) {
        go(3);
        return;
      }
      state.installing = true;
      renderPick();
      try {
        for (const slug of state.selected) {
          await addSeedBook(slug);
        }
        playSfx('success');
        tapHaptic('success');
        go(3);
      } catch (e) {
        state.installing = false;
        toast(String(e.message || e), 'err');
        playSfx('error');
        renderPick();
      }
    });
  }

  function renderDone() {
    overlay.innerHTML = `
      <div class="onb-step">
        <div class="onb-progress">${progress()}</div>
        <div class="onb-body onb-center">
          <div class="onb-mark onb-mark-ok">✓</div>
          <h2 class="onb-h1">You're set.</h2>
          <p class="onb-lead">Tomorrow morning, open DailyPage and dictate your routine. We'll pull 5 actions from these passages.</p>
        </div>
        <div class="onb-foot">
          <button class="cta-lg" id="onb-finish">Open today</button>
        </div>
      </div>`;
    overlay
      .querySelector('#onb-finish')
      .addEventListener('click', () => finish({ jumpTo: 'today' }));
  }

  function render() {
    if (step === 0) renderWelcome();
    else if (step === 1) renderKey();
    else if (step === 2) renderPick();
    else renderDone();
  }
  render();
  // Tiny enter animation.
  requestAnimationFrame(() => overlay.classList.add('onb-enter'));
}
