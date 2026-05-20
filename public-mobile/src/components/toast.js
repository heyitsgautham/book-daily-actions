// Global toast (single instance, above tab bar)
let el = null;
let timer = null;

export function toast(msg, kind = '') {
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = `toast ${kind} show`;
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), 3400);
}
