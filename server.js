const express = require('express');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

const PORT = 5174;
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const BOOKS_FILE = path.join(DATA_DIR, 'books.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(BOOKS_FILE)) fs.writeFileSync(BOOKS_FILE, '[]');

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: 50 * 1024 * 1024 },
});

// ---------- storage ----------
function loadBooks() {
  try { return JSON.parse(fs.readFileSync(BOOKS_FILE, 'utf-8')); } catch { return []; }
}
function saveBooks(books) {
  fs.writeFileSync(BOOKS_FILE, JSON.stringify(books, null, 2));
}

// ---------- extraction ----------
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

function cleanText(t) {
  return t
    .replace(/\r\n/g, '\n')
    .replace(/-\n(\w)/g, '$1')                       // de-hyphenate line breaks
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n\n')
    // terminate heading-like lines (no end punct) so they don't merge into next sentence
    .replace(/([A-Za-z0-9)"'])\n(?=[A-Z])/g, '$1. ');
}

function splitSentences(text) {
  // naive sentence split on . ! ? followed by space/newline + capital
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
  if (/\bI\s|\bmy\b|\bme\b/i.test(s)) score -= 1; // anecdotes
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
  // Light rewrite: strip leading conjunctions, capitalize
  let out = s.replace(/^(and|but|so|then|also|however|therefore|thus|moreover)[,\s]+/i, '');
  out = out.trim();
  out = out.charAt(0).toUpperCase() + out.slice(1);
  if (!/[.!?]$/.test(out)) out += '.';
  return out;
}

function extractActions(text) {
  const cleaned = cleanText(text);
  const sents = splitSentences(cleaned);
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

  // fallback: if not enough, top-N by score regardless
  if (picked.length < 5) {
    for (const { s } of scored) {
      if (picked.length >= 5) break;
      if (!picked.includes(s) && !picked.some(p => similar(p, s) > 0.6)) picked.push(s);
    }
  }

  // last-ditch: take from any sentence
  if (picked.length < 5) {
    for (const s of sents) {
      if (picked.length >= 5) break;
      if (!picked.includes(s)) picked.push(s);
    }
  }

  return picked.slice(0, 5).map(toImperative);
}

function guessTitle(filename, text) {
  const cleaned = cleanText(text).slice(0, 800).split('\n').map(l => l.trim()).filter(Boolean);
  for (const line of cleaned) {
    if (line.length > 3 && line.length < 80 && /[a-zA-Z]/.test(line) && !/\d{4}/.test(line)) {
      return line;
    }
  }
  return filename.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
}

// ---------- routes ----------
app.post('/api/books', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No PDF uploaded' });
    const buf = fs.readFileSync(req.file.path);
    const parsed = await pdfParse(buf);
    const title = (req.body.title && req.body.title.trim())
      || (parsed.info && parsed.info.Title)
      || guessTitle(req.file.originalname, parsed.text);
    const author = (req.body.author && req.body.author.trim())
      || (parsed.info && parsed.info.Author)
      || '';

    const actions = extractActions(parsed.text || '');
    if (!actions.length) {
      return res.status(422).json({ error: 'Could not extract actions from this PDF.' });
    }

    const book = {
      id: uuidv4(),
      title: String(title).trim(),
      author: String(author).trim(),
      pages: parsed.numpages || 0,
      uploadedAt: new Date().toISOString(),
      actions: actions.map((text, i) => ({
        id: uuidv4(),
        text,
        position: i,
        tried: false,
        triedDates: [],
      })),
    };

    const books = loadBooks();
    books.unshift(book);
    saveBooks(books);

    // remove temp upload
    try { fs.unlinkSync(req.file.path); } catch {}

    res.json(book);
  } catch (err) {
    console.error('upload err', err);
    res.status(500).json({ error: err.message || 'Failed to process PDF' });
  }
});

app.get('/api/books', (req, res) => {
  res.json(loadBooks());
});

app.get('/api/books/:id', (req, res) => {
  const book = loadBooks().find(b => b.id === req.params.id);
  if (!book) return res.status(404).json({ error: 'Not found' });
  res.json(book);
});

app.delete('/api/books/:id', (req, res) => {
  const books = loadBooks();
  const next = books.filter(b => b.id !== req.params.id);
  saveBooks(next);
  res.json({ ok: true });
});

app.post('/api/books/:id/actions/:actionId/tried', (req, res) => {
  const books = loadBooks();
  const book = books.find(b => b.id === req.params.id);
  if (!book) return res.status(404).json({ error: 'Not found' });
  const action = book.actions.find(a => a.id === req.params.actionId);
  if (!action) return res.status(404).json({ error: 'Action not found' });

  const today = new Date().toISOString().slice(0, 10);
  if (req.body.undo) {
    action.triedDates = (action.triedDates || []).filter(d => d !== today);
    action.tried = action.triedDates.length > 0;
  } else {
    action.triedDates = Array.from(new Set([...(action.triedDates || []), today]));
    action.tried = true;
  }
  saveBooks(books);
  res.json(action);
});

app.get('/api/today', (req, res) => {
  const books = loadBooks();
  if (!books.length) return res.json(null);
  // gather all actions
  const all = [];
  for (const b of books) {
    for (const a of b.actions) {
      all.push({ book: { id: b.id, title: b.title, author: b.author }, action: a });
    }
  }
  if (!all.length) return res.json(null);
  // deterministic by day-of-year so same pick each day
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const doy = Math.floor((now - start) / 86400000);
  const idx = doy % all.length;
  res.json(all[idx]);
});

app.get('/api/stats', (req, res) => {
  const books = loadBooks();
  let total = 0, tried = 0, sessions = 0;
  const dateSet = new Set();
  for (const b of books) for (const a of b.actions) {
    total++;
    if (a.tried) tried++;
    for (const d of (a.triedDates || [])) { sessions++; dateSet.add(d); }
  }
  res.json({ books: books.length, total, tried, sessions, daysActive: dateSet.size });
});

app.listen(PORT, () => {
  const line = `  ║   http://localhost:${PORT}   ║`;
  const bar = '  ' + '═'.repeat(line.length - 2);
  console.log(bar);
  console.log(line);
  console.log(bar);
  console.log('  DailyPage server up. POST a PDF to /api/books');
});
