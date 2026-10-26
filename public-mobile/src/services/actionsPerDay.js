// How many actions the daily plan holds. Kept apart from the store so the
// notification service can read it without loading the whole plan state.

const COUNT_KEY = 'dailypage:actions-per-day:v1';
const COUNT_MIN = 3,
  COUNT_MAX = 10,
  COUNT_DEFAULT = 5;

export const ACTIONS_PER_DAY_RANGE = { min: COUNT_MIN, max: COUNT_MAX, default: COUNT_DEFAULT };

export function getActionsPerDay() {
  const n = parseInt(localStorage.getItem(COUNT_KEY), 10);
  if (Number.isFinite(n) && n >= COUNT_MIN && n <= COUNT_MAX) return n;
  return COUNT_DEFAULT;
}

// Clamps to the allowed range and returns the value it stored.
export function saveActionsPerDay(n) {
  const v = Math.min(COUNT_MAX, Math.max(COUNT_MIN, parseInt(n, 10) || COUNT_DEFAULT));
  localStorage.setItem(COUNT_KEY, String(v));
  return v;
}
