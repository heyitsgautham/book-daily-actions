export function escapeHtml(s) {
  return String(s).replace(
    /[&<>"']/g,
    (m) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[m],
  );
}

export function coverIndex(seed) {
  let h = 0;
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 6;
}

export function truncate(s, n) {
  return s.length <= n ? s : s.slice(0, n - 1).trimEnd() + '…';
}

// Local calendar date as YYYY-MM-DD. Plans, routines and the streak log are
// keyed by this, so a new day starts at the phone's midnight.
export function localDay(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Day of the year in local time, 1 on January 1st. Counts whole calendar
// days, so the 23-hour day of a daylight saving change does not push the
// rollover to 1 a.m. for the rest of the summer.
export function dayOfYear(date = new Date()) {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return (day - Date.UTC(date.getFullYear(), 0, 0)) / 86400000;
}

export function fmtDate(d) {
  return new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

export function todayLong() {
  return new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

let hapticsImpl = null;
export function setHaptics(impl) {
  hapticsImpl = impl;
}
export function tapHaptic(style = 'light') {
  try {
    hapticsImpl && hapticsImpl(style);
  } catch {}
}
