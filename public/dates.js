// Calendar helpers for the web client. The server records tried dates as
// local YYYY-MM-DD strings, so the client compares and prints them in local
// time as well.

function pad(n) {
  return String(n).padStart(2, '0');
}

// Local calendar date as YYYY-MM-DD.
export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Day of the year in local time, 1 on January 1st, counted in whole
// calendar days so daylight saving changes do not shift it.
export function dayOfYear(date = new Date()) {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return (day - Date.UTC(date.getFullYear(), 0, 0)) / 86400000;
}

// "March 9" for a YYYY-MM-DD day or a full ISO timestamp. new Date() reads a
// bare YYYY-MM-DD as UTC midnight, which is the previous evening west of
// Greenwich, so bare days are built from their parts in local time.
export function formatDay(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}
