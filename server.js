import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
// The package entry point runs a debug harness when it has no parent module,
// which is always the case under ESM, so import the library file directly.
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import { v4 as uuidv4 } from 'uuid';
import { extractActions, guessTitle } from './src/extract.js';

const __dirname = import.meta.dirname;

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
