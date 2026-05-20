// Theme preference. Values: 'system' | 'light' | 'dark'.
// 'system' removes data-theme and lets prefers-color-scheme drive the palette.
// Persisted in localStorage; applied to <html> ASAP at boot to avoid a flash.

const KEY = 'dailypage:theme:v1';
const VALID = new Set(['system', 'light', 'dark']);

export function getTheme() {
  const v = localStorage.getItem(KEY);
  return VALID.has(v) ? v : 'system';
}

export function setTheme(t) {
  if (!VALID.has(t)) t = 'system';
  if (t === 'system') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, t);
  applyTheme(t);
}

export function applyTheme(t = getTheme()) {
  const root = document.documentElement;
  if (t === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
}
