// Heuristic action extraction (ported from server.js, identical scoring)
const ACTION_STARTERS = [
  'try', 'do', 'start', 'stop', 'write', 'ask', 'listen', 'schedule', 'focus',
  'practice', 'avoid', 'spend', 'review', 'reflect', 'read', 'note', 'identify',
  'plan', 'commit', 'create', 'build', 'make', 'set', 'choose', 'pick',
  'eliminate', 'reduce', 'increase', 'measure', 'track', 'visualize', 'imagine',
  'remember', 'consider', 'breathe', 'walk', 'meditate', 'journal', 'pause',
  'observe', 'replace', 'rewrite', 'design', 'limit', 'block', 'batch',
];
const ACTION_PHRASES = [
  'you can', 'you should', 'you must', 'you need to', 'try to', 'make sure',
  'instead of', 'one way', 'a simple way', 'every day', 'each day', 'daily',
  'when you', 'before you', 'the key is', 'the trick is', 'rule of thumb',
];

export function cleanText(t) {
  return t
    .replace(/\r\n/g, '\n')
    .replace(/-\n(\w)/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n\n')
    .replace(/([A-Za-z0-9)"'])\n+(?=[A-Z])/g, '$1. ');
}

function splitSentences(text) {
  const flat = text.replace(/\n+/g, ' ');
  const raw = flat.split(/(?<=[.!?])\s+(?=[A-Z"“])/);
  return raw.map(s => s.trim()).filter(s => s.length > 30 && s.length < 280);
}

function scoreSentence(s) {
  const lower = s.toLowerCase();
  let score = 0;
  const first = lower.split(/\s+/)[0].replace(/[^a-z]/g, '');
  if (ACTION_STARTERS.includes(first)) score += 6;
  for (const p of ACTION_PHRASES) if (lower.includes(p)) score += 2;
  if (/\b(today|tomorrow|this week|each morning|tonight)\b/.test(lower)) score += 3;
  if (/\b\d+\s*(minutes?|hours?|times|days)\b/.test(lower)) score += 2;
  if (/[?]/.test(s)) score -= 4;
  if (/\bI\s|\bmy\b|\bme\b/i.test(s)) score -= 1;
  if (/\b(figure|chapter|appendix|table)\s*\d/i.test(s)) score -= 6;
  if (s.length > 60 && s.length < 200) score += 2;
  return score;
}

function similar(a, b) {
  const wa = new Set(a.toLowerCase().split(/\W+/).filter(w => w.length > 4));
  const wb = new Set(b.toLowerCase().split(/\W+/).filter(w => w.length > 4));
  if (!wa.size || !wb.size) return 0;
  let overlap = 0;
  for (const w of wa) if (wb.has(w)) overlap++;
  return overlap / Math.min(wa.size, wb.size);
}

function toImperative(s) {
  let out = s.replace(/^(and|but|so|then|also|however|therefore|thus|moreover)[,\s]+/i, '').trim();
  out = out.charAt(0).toUpperCase() + out.slice(1);
  if (!/[.!?]$/.test(out)) out += '.';
  return out;
}

export function extractActions(text) {
  const sents = splitSentences(cleanText(text));
  const scored = sents
    .map(s => ({ s, score: scoreSentence(s) }))
    .filter(x => x.score >= 5)
    .sort((a, b) => b.score - a.score);

  const picked = [];
  for (const { s } of scored) {
    if (picked.length >= 5) break;
    if (picked.some(p => similar(p, s) > 0.5)) continue;
    picked.push(s);
  }
  if (picked.length < 5) {
    for (const { s } of scored) {
      if (picked.length >= 5) break;
      if (!picked.includes(s) && !picked.some(p => similar(p, s) > 0.6)) picked.push(s);
    }
  }
  if (picked.length < 5) {
    for (const s of sents) {
      if (picked.length >= 5) break;
      if (!picked.includes(s)) picked.push(s);
    }
  }
  return picked.slice(0, 5).map(toImperative);
}

export function guessTitle(filename, text) {
  const lines = cleanText(text).slice(0, 800).split('\n').map(l => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (line.length > 3 && line.length < 80 && /[a-zA-Z]/.test(line) && !/\d{4}/.test(line)) return line;
  }
  return filename.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
}
