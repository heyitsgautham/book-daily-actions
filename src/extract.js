// Heuristic action extraction: turn raw book text into five imperative,
// action-flavored sentences. No network, no model, deterministic output.

export const ACTION_COUNT = 5;

const ACTION_STARTERS = [
  'try',
  'do',
  'start',
  'stop',
  'write',
  'ask',
  'listen',
  'schedule',
  'focus',
  'practice',
  'avoid',
  'spend',
  'review',
  'reflect',
  'read',
  'note',
  'identify',
  'plan',
  'commit',
  'create',
  'build',
  'make',
  'set',
  'choose',
  'pick',
  'eliminate',
  'reduce',
  'increase',
  'measure',
  'track',
  'visualize',
  'imagine',
  'remember',
  'consider',
  'breathe',
  'walk',
  'meditate',
  'journal',
  'pause',
  'observe',
  'replace',
  'rewrite',
  'design',
  'limit',
  'block',
  'batch',
];
const ACTION_PHRASES = [
  'you can',
  'you should',
  'you must',
  'you need to',
  'try to',
  'make sure',
  'instead of',
  'one way',
  'a simple way',
  'every day',
  'each day',
  'daily',
  'when you',
  'before you',
  'the key is',
  'the trick is',
  'rule of thumb',
];

// Sentences must score at least this much to count as an action.
const MIN_SCORE = 5;

/** @param {string} t */
export function cleanText(t) {
  return (
    t
      .replace(/\r\n/g, '\n')
      .replace(/-\n(\w)/g, '$1') // de-hyphenate line breaks
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{2,}/g, '\n\n')
      // terminate heading-like lines (no end punct) so they don't merge into next sentence
      .replace(/([A-Za-z0-9)"'])\n(?=[A-Z])/g, '$1. ')
      // same for a heading followed by a blank line, keeping the paragraph break
      .replace(/([A-Za-z0-9)"'])\n\n(?=[A-Z])/g, '$1.\n\n')
  );
}

/** @param {string} text */
export function splitSentences(text) {
  // naive sentence split on . ! ? followed by space/newline + capital
  const flat = text.replace(/\n+/g, ' ');
  const raw = flat.split(/(?<=[.!?])\s+(?=[A-Z"“])/);
  return raw.map((s) => s.trim()).filter((s) => s.length > 30 && s.length < 280);
}

/** @param {string} s */
export function scoreSentence(s) {
  const lower = s.toLowerCase();
  let score = 0;
  const first = lower.split(/\s+/)[0].replace(/[^a-z]/g, '');
  if (ACTION_STARTERS.includes(first)) score += 6;
  for (const p of ACTION_PHRASES) if (lower.includes(p)) score += 2;
  if (/\b(today|tomorrow|this week|each morning|tonight)\b/.test(lower)) score += 3;
  if (/\b\d+\s*(minutes?|hours?|times|days)\b/.test(lower)) score += 2;
  if (/[?]/.test(s)) score -= 4;
  if (/\bI\s|\bmy\b|\bme\b/i.test(s)) score -= 1; // anecdotes
  if (/\b(figure|chapter|appendix|table)\s*\d/i.test(s)) score -= 6;
  if (s.length > 60 && s.length < 200) score += 2;
  return score;
}

// Share of long words (5+ letters) the two sentences have in common,
// relative to the shorter one. 0 means no overlap, 1 means a subset.
/**
 * @param {string} a
 * @param {string} b
 */
export function similar(a, b) {
  const wa = new Set(
    a
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 4),
  );
  const wb = new Set(
    b
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 4),
  );
  if (!wa.size || !wb.size) return 0;
  let overlap = 0;
  for (const w of wa) if (wb.has(w)) overlap++;
  return overlap / Math.min(wa.size, wb.size);
}

/** @param {string} s */
export function toImperative(s) {
  // Light rewrite: strip leading conjunctions, capitalize
  let out = s.replace(/^(and|but|so|then|also|however|therefore|thus|moreover)[,\s]+/i, '');
  out = out.trim();
  out = out.charAt(0).toUpperCase() + out.slice(1);
  if (!/[.!?]$/.test(out)) out += '.';
  return out;
}

/**
 * @param {string} text
 * @returns {string[]}
 */
export function extractActions(text) {
  const cleaned = cleanText(text);
  const sents = splitSentences(cleaned);
  const scored = sents
    .map((s) => ({ s, score: scoreSentence(s) }))
    .filter((x) => x.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score);

  /** @type {string[]} */
  const picked = [];
  for (const { s } of scored) {
    if (picked.length >= ACTION_COUNT) break;
    if (picked.some((p) => similar(p, s) > 0.5)) continue;
    picked.push(s);
  }

  // fallback: if not enough, top-N by score with a looser similarity bar
  if (picked.length < ACTION_COUNT) {
    for (const { s } of scored) {
      if (picked.length >= ACTION_COUNT) break;
      if (!picked.includes(s) && !picked.some((p) => similar(p, s) > 0.6)) picked.push(s);
    }
  }

  // last-ditch: take from any sentence
  if (picked.length < ACTION_COUNT) {
    for (const s of sents) {
      if (picked.length >= ACTION_COUNT) break;
      if (!picked.includes(s)) picked.push(s);
    }
  }

  return picked.slice(0, ACTION_COUNT).map(toImperative);
}

/**
 * @param {string} filename
 * @param {string} text
 */
export function guessTitle(filename, text) {
  const cleaned = cleanText(text)
    .slice(0, 800)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of cleaned) {
    if (line.length > 3 && line.length < 80 && /[a-zA-Z]/.test(line) && !/\d{4}/.test(line)) {
      // drop the period cleanText adds to heading lines
      return line.replace(/\.$/, '');
    }
  }
  return filename.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
}
