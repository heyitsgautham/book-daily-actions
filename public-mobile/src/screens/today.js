// Today: 5 daily actions, retrieved via RAG, with per-card ✓ ✗ ↻ → buttons.
import {
  getBook,
  getBooks,
  getRoutine,
  getPlanShell,
  generateTodayPlan,
  setPlanItemStatus,
  regenPlanItem,
  subscribe,
  hasIndexedBooks,
  getStreak,
  getActionsPerDay,
} from '../state/store.js';
import { hasApiKey } from '../services/gemini.js';
import { escapeHtml, todayLong, tapHaptic } from '../services/util.js';
import { playSfx } from '../services/sfx.js';
import { planItemHTML } from '../components/cards.js';
import { toast } from '../components/toast.js';
import { openVoiceSheet } from '../components/voiceSheet.js';

export function TodayScreen(_props, ctx) {
  const el = document.createElement('div');
  el.className = 'scr scr-today';

  let busy = false;
  let promptedSheet = false; // only auto-open once per mount

  async function generate({ surprise } = {}) {
    if (busy) return;
    busy = true;
    render();
    try {
      await generateTodayPlan({ surprise });
      playSfx('success');
    } catch (err) {
      console.error(err);
      playSfx('error');
      toast(err.message || 'Could not build plan', 'err');
    } finally {
      busy = false;
      render();
    }
  }

  function askRoutine() {
    openVoiceSheet({
      onSubmit: (transcript) => {
        // Save routine and regenerate.
        import('../state/store.js').then(({ setRoutine }) => {
          setRoutine(transcript);
          generate({ surprise: false });
        });
      },
      onSurprise: () => generate({ surprise: true }),
      onSkip: () => {
        /* leave empty */ render();
      },
    });
  }

  function render() {
    const books = getBooks();
    const indexed = hasIndexedBooks();
    const routine = getRoutine();
    const plan = getPlanShell();
    const now = new Date();
    const doy = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);

    // No books at all → onboarding
    if (!books.length) {
      el.innerHTML = `
        <div class="today-empty">
          <div class="te-mark">D</div>
          <h1>Add your first book</h1>
          <p>Drop a PDF in. We index it once, then surface 5 tiny actions every morning.</p>
          <button class="cta-lg" id="te-add">Add a book</button>
        </div>`;
      el.querySelector('#te-add').addEventListener('click', () => {
        tapHaptic('light');
        playSfx('tap');
        ctx.nav.switchTab('add');
      });
      return;
    }

    // Books exist but no API key → blocker
    if (!hasApiKey()) {
      el.innerHTML = `
        <div class="today-empty">
          <div class="te-mark">⚙</div>
          <h1>Set your Gemini key</h1>
          <p>Generation uses your own Gemini key. Free tier is plenty. Add it once.</p>
          <button class="cta-lg" id="te-key">Open Settings</button>
        </div>`;
      el.querySelector('#te-key').addEventListener('click', () => {
        tapHaptic('light');
        playSfx('tap');
        ctx.nav.switchTab('profile');
      });
      return;
    }

    // Books not yet indexed (legacy)
    if (!indexed) {
      el.innerHTML = `
        <div class="today-empty">
          <div class="te-mark">↺</div>
          <h1>Re-add your books</h1>
          <p>The engine now indexes books with embeddings. Add a PDF to begin.</p>
          <button class="cta-lg" id="te-add">Add a book</button>
        </div>`;
      el.querySelector('#te-add').addEventListener('click', () => {
        tapHaptic('light');
        playSfx('tap');
        ctx.nav.switchTab('add');
      });
      return;
    }

    // No plan yet for today → prompt for routine on first show.
    if (!plan || !plan.items?.length) {
      if (busy) {
        el.innerHTML = renderLoading();
        return;
      }
      el.innerHTML = `
        <div class="today-top">
          <div class="td-eyebrow">TODAY · ${todayLong().toUpperCase()}</div>
          <div class="td-day">${String(doy).padStart(3, '0')}<span>day of the year</span></div>
          ${streakChipHTML()}
        </div>
        <div class="today-empty">
          <h2>Let's curate today.</h2>
          <p>Tell me about your day. We'll pull ${getActionsPerDay()} actions from your books that fit.</p>
          <div class="td-cta-row">
            <button class="cta-lg" id="t-voice">Dictate routine</button>
            <button class="ghost-btn" id="t-surprise">Surprise me</button>
          </div>
        </div>`;
      el.querySelector('#t-voice').addEventListener('click', () => {
        tapHaptic('light');
        playSfx('tap');
        askRoutine();
      });
      el.querySelector('#t-surprise').addEventListener('click', () => {
        tapHaptic('light');
        playSfx('tap');
        generate({ surprise: true });
      });

      if (!promptedSheet && !routine) {
        promptedSheet = true;
        setTimeout(askRoutine, 240);
      }
      return;
    }

    // Have plan → render 5 cards.
    const items = plan.items;
    const cards = items.map((it, i) => planItemHTML(it, getBook(it.bookId), i)).join('');
    el.innerHTML = `
      <div class="today-top">
        <div class="td-eyebrow">TODAY · ${todayLong().toUpperCase()}</div>
        <div class="td-day">${String(doy).padStart(3, '0')}<span>day of the year</span></div>
        ${streakChipHTML()}
        ${plan.transcript ? `<div class="td-routine">For: <em>${escapeHtml(truncateMid(plan.transcript, 96))}</em></div>` : ''}
        <div class="td-tools">
          <button class="chip-btn" id="t-revoice">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="3" width="6" height="12" rx="3"/>
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>
            Re-dictate
          </button>
          <button class="chip-btn" id="t-surprise2">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round">
              <path d="M16 3h5v5"/><path d="M21 3 3 21"/>
              <path d="M3 16v5h5"/></svg>
            Surprise me
          </button>
        </div>
      </div>
      <ol class="plan-list">${cards}</ol>
      <p class="td-hint">${
        items.every((i) => i.status && i.status !== 'pending')
          ? 'Whole page done. Come back tomorrow.'
          : `${items.length} small actions. Do what you can.`
      }</p>`;

    el.querySelector('#t-revoice').addEventListener('click', () => {
      tapHaptic('light');
      playSfx('tap');
      askRoutine();
    });
    el.querySelector('#t-surprise2').addEventListener('click', () => {
      tapHaptic('light');
      playSfx('tap');
      generate({ surprise: true });
    });

    el.querySelectorAll('.plan-item').forEach((li) => {
      const id = li.dataset.id;
      const srcToggle = li.querySelector('.pi-src-toggle');
      if (srcToggle) {
        srcToggle.addEventListener('click', (e) => {
          e.stopPropagation();
          const quote = li.querySelector('.pi-quote');
          const open = quote.hasAttribute('hidden');
          quote.toggleAttribute('hidden', !open);
          srcToggle.setAttribute('aria-expanded', String(open));
          srcToggle.classList.toggle('is-open', open);
          tapHaptic('light');
          playSfx('tap');
        });
      }
      li.querySelectorAll('.pi-btn').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const act = btn.dataset.act;
          if (act === 'done') {
            setPlanItemStatus(id, 'done');
            playSfx('success');
            tapHaptic('success');
          } else if (act === 'skip') {
            setPlanItemStatus(id, 'skipped');
            playSfx('skip');
            tapHaptic('light');
          } else if (act === 'postpone') {
            setPlanItemStatus(id, 'postponed');
            playSfx('postpone');
            tapHaptic('light');
            toast('Postponed — back tomorrow.', 'ok');
          } else if (act === 'regen') {
            playSfx('regen');
            tapHaptic('medium');
            li.classList.add('is-regen');
            try {
              await regenPlanItem(id);
            } catch (err) {
              const msg = /failed to fetch|networkerror|timeout/i.test(String(err.message))
                ? "Couldn't reach Gemini. Check your connection."
                : err.message || 'Regen failed';
              toast(msg, 'err');
              playSfx('error');
            } finally {
              li.classList.remove('is-regen');
            }
          }
        });
      });
    });
  }

  function renderLoading() {
    return `
      <div class="today-loading">
        <div class="spinner-lg"></div>
        <h3>Curating your day…</h3>
        <p>Searching passages · drafting actions.</p>
      </div>`;
  }

  function streakChipHTML() {
    const { streak, graceUsed } = getStreak();
    if (streak < 2) return '';
    return `
      <div class="td-streak">
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2c1 3-1 4.2-1 6.2 0 1.2.9 2 2 2 1.2 0 2-1 2-2.8 2 1.8 3.2 4 3.2 6.9a7.4 7.4 0 0 1-14.4 0c0-3 1.8-5.7 5-7.9 1.2-.8 3.2-1.4 3.2-4.4z"/>
        </svg>
        <span>${streak} day streak</span>
        ${graceUsed ? '<i class="td-grace" title="Grace day used"></i>' : ''}
      </div>`;
  }

  function truncateMid(s, n) {
    if (s.length <= n) return s;
    const half = Math.floor((n - 1) / 2);
    return s.slice(0, half) + '…' + s.slice(s.length - half);
  }

  const unsub = subscribe(render);
  render();
  return { el, onShow: render, onDestroy: unsub };
}
