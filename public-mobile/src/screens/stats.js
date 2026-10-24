import { getStats, subscribe } from '../state/store.js';
import { createHeader } from '../components/header.js';

export function StatsScreen() {
  const el = document.createElement('div');
  el.className = 'scr';
  const header = createHeader({ title: 'Stats', eyebrow: 'YOUR PRACTICE' });
  const scroll = document.createElement('div');
  scroll.className = 'scr-scroll';
  el.appendChild(header.el);
  el.appendChild(scroll);
  header.bindScroll(scroll);

  function render() {
    const s = getStats();
    const totalAttempted = s.done + s.skipped + s.postponed;
    const pct = totalAttempted ? Math.round((s.done / totalAttempted) * 100) : 0;
    const C = 2 * Math.PI * 52;
    scroll.innerHTML = `
      <div class="ring-wrap">
        <svg class="ring" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="52" class="ring-bg"/>
          <circle cx="60" cy="60" r="52" class="ring-fg"
            stroke-dasharray="${C}" stroke-dashoffset="${C - (C * pct) / 100}"/>
        </svg>
        <div class="ring-center">
          <div class="ring-num">${pct}%</div>
          <div class="ring-lbl">done</div>
        </div>
      </div>
      <div class="stat-grid">
        <div class="stat-cell"><div class="sc-num">${s.books}</div><div class="sc-lbl">Books</div></div>
        <div class="stat-cell"><div class="sc-num">${s.done}</div><div class="sc-lbl">Done</div></div>
        <div class="stat-cell"><div class="sc-num">${s.daysActive}</div><div class="sc-lbl">Days</div></div>
        <div class="stat-cell"><div class="sc-num">${s.postponed}</div><div class="sc-lbl">Postponed</div></div>
      </div>
      <div class="stat-note">
        ${
          totalAttempted
            ? `You've completed <strong>${s.done}</strong> action${s.done === 1 ? '' : 's'} across <strong>${s.daysActive}</strong> day${s.daysActive === 1 ? '' : 's'}. Keep turning the page.`
            : `No stats yet — finish today's page to start the streak.`
        }
      </div>
    `;
  }

  const unsub = subscribe(render);
  render();
  return { el, onShow: render, onDestroy: unsub };
}
