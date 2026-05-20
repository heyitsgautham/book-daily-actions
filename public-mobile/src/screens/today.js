import { getToday, toggleTried, skipToday, regenerateToday, subscribe } from '../state/store.js';
import { escapeHtml, coverIndex, todayLong, tapHaptic } from '../services/util.js';
import { playSfx } from '../services/sfx.js';
import { toast } from '../components/toast.js';

const THEME_LABEL = {
  focus: 'Focus', discipline: 'Discipline', social: 'Social',
  strategy: 'Strategy', courage: 'Courage', habits: 'Habits',
};

export function TodayScreen(_props, ctx) {
  const el = document.createElement('div');
  el.className = 'scr scr-today';

  function render() {
    const t = getToday();
    if (!t) {
      el.innerHTML = `
        <div class="today-empty">
          <div class="te-mark">D</div>
          <h1>Your daily page<br>awaits</h1>
          <p>Add a book and we’ll surface one small thing to try — a new page every day.</p>
          <button class="cta-lg" id="te-add">Add your first book</button>
        </div>`;
      el.querySelector('#te-add').addEventListener('click', () => {
        tapHaptic('light'); playSfx('tap');
        ctx.nav.switchTab('add');
      });
      return;
    }
    const { book, action, dayOfYear, routine, carriedFrom } = t;
    const triedToday = (action.triedDates || []).includes(new Date().toISOString().slice(0, 10));
    const cv = coverIndex(book.id);
    const themeChips = (routine && routine.themes && routine.themes.length)
      ? routine.themes.map(th => `<span class="theme-chip">${THEME_LABEL[th] || th}</span>`).join('')
      : '';

    el.innerHTML = `
      <div class="today-top">
        <div class="td-eyebrow">TODAY · ${todayLong().toUpperCase()}</div>
        <div class="td-day">${String(dayOfYear).padStart(3, '0')}<span>day of the year</span></div>
        ${carriedFrom ? `<div class="carry-tag">Carried over from yesterday</div>` : ''}
        ${themeChips ? `<div class="td-themes">For your day: ${themeChips}</div>` : ''}
      </div>
      <div class="today-card">
        <div class="tc-quote">
          <span class="q q-open">“</span><span class="q-body">${escapeHtml(action.text).replace(/\.$/, '')}</span><span class="q q-close">”</span>
        </div>
        <div class="tc-src">
          <span class="tc-cover cv-${cv}">${escapeHtml(book.title.slice(0,1).toUpperCase())}</span>
          <span>From <strong>${escapeHtml(book.title)}</strong>${book.author ? `<br>by ${escapeHtml(book.author)}` : ''}</span>
        </div>
      </div>
      <button class="cta-lg ${triedToday ? 'is-done' : ''}" id="td-try">
        ${triedToday ? '✓ Tried today — nice' : 'Mark as tried'}
      </button>
      <div class="td-mini-row">
        <button class="mini-btn" id="td-regen" title="Pick a different action">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M21 3v5h-5"/>
            <path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M3 21v-5h5"/>
          </svg>
          <span>Regen</span>
        </button>
        <button class="mini-btn" id="td-skip" title="Skip — try this tomorrow">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 4v16M9 4l10 8-10 8z"/>
          </svg>
          <span>Skip</span>
        </button>
      </div>
      <p class="td-hint">${triedToday ? 'Come back tomorrow for the next page.' : 'One small action. That’s the whole game.'}</p>
    `;

    el.querySelector('#td-try').addEventListener('click', () => {
      tapHaptic(triedToday ? 'light' : 'success');
      playSfx(triedToday ? 'tap' : 'success');
      toggleTried(book.id, action.id, triedToday);
      if (!triedToday) toast('Logged. See you tomorrow.', 'ok');
    });
    el.querySelector('#td-regen').addEventListener('click', () => {
      tapHaptic('medium'); playSfx('page');
      regenerateToday();
      toast('New action picked.', 'ok');
    });
    el.querySelector('#td-skip').addEventListener('click', () => {
      tapHaptic('medium'); playSfx('tab');
      skipToday();
      toast('Skipped — pulled the next one.', 'ok');
    });
  }

  const unsub = subscribe(render);
  render();
  return { el, onShow: render, onDestroy: unsub };
}
