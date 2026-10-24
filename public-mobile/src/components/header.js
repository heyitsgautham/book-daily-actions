// iOS-style screen header: compact bar + large title
import { escapeHtml } from '../services/util.js';

export function createHeader({ title, eyebrow, onBack, right }) {
  const wrap = document.createElement('header');
  wrap.className = 'scr-header';
  wrap.innerHTML = `
    <div class="scr-bar">
      ${
        onBack
          ? `<button class="scr-back" aria-label="Back">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"
          stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>
        <span>Back</span>
      </button>`
          : '<span class="scr-back-spacer"></span>'
      }
      <div class="scr-bar-title">${escapeHtml(title)}</div>
      <div class="scr-bar-right">${right ? right.outerHTML : ''}</div>
    </div>
    <div class="scr-large">
      ${eyebrow ? `<div class="scr-eyebrow">${escapeHtml(eyebrow)}</div>` : ''}
      <h1 class="scr-title">${escapeHtml(title)}</h1>
    </div>
  `;

  if (onBack) wrap.querySelector('.scr-back').addEventListener('click', onBack);

  // collapse large title into bar on scroll
  const bar = wrap.querySelector('.scr-bar');
  const large = wrap.querySelector('.scr-large');
  return {
    el: wrap,
    bindScroll(scroller) {
      scroller.addEventListener(
        'scroll',
        () => {
          const collapsed = scroller.scrollTop > 36;
          bar.classList.toggle('is-solid', collapsed);
          large.style.opacity = String(Math.max(0, 1 - scroller.scrollTop / 44));
          large.style.transform = `translateY(${Math.min(0, -scroller.scrollTop * 0.3)}px)`;
        },
        { passive: true },
      );
    },
    rightSlot: wrap.querySelector('.scr-bar-right'),
  };
}
