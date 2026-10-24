// Bottom tab bar (iOS-style, blur, safe-area). 5 buttons with center accent.
const ICONS = {
  today:
    '<path d="M12 3v2M5 7h14a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a1 1 0 0 1 1-1Z"/><path d="M4 11h16M9 15.5l2 2 4-4"/>',
  library: '<path d="M5 4h4v16H5zM11 4h3l3 14-3 1-3-1zM15.5 5.5l3.6-1 .9 3.4"/>',
  add: '<path d="M12 6v12M6 12h12"/>',
  stats: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  profile: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20.5a7 7 0 0 1 14 0"/>',
};
const LABELS = {
  today: 'Today',
  library: 'Library',
  add: 'Add',
  stats: 'Stats',
  profile: 'Profile',
};

export function createTabBar(tabs, onSelect) {
  const bar = document.createElement('nav');
  bar.className = 'tabbar';
  bar.innerHTML = tabs
    .map(
      (t) => `
    <button class="tab ${t === 'add' ? 'tab-accent' : ''}" data-tab="${t}" aria-label="${LABELS[t]}">
      <span class="tab-ic">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"
          stroke-linecap="round" stroke-linejoin="round">${ICONS[t]}</svg>
      </span>
      <span class="tab-lbl">${LABELS[t]}</span>
    </button>
  `,
    )
    .join('');

  bar.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => onSelect(btn.dataset.tab));
  });

  return {
    el: bar,
    setActive(tab) {
      bar
        .querySelectorAll('.tab')
        .forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
    },
  };
}
