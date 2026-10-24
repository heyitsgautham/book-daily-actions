import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
// The package entry point runs a debug harness when it has no parent module,
// which is always the case under ESM, so import the library file directly.
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import { computeStats, createBook, pickToday, setTried } from './src/books.js';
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

    const book = createBook({
      title,
      author,
      pages: parsed.numpages,
      actions,
      now: new Date(),
    });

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

  setTried(action, { undo: Boolean(req.body.undo), now: new Date() });
  saveBooks(books);
  res.json(action);
});

app.get('/api/today', (req, res) => {
  res.json(pickToday(loadBooks(), new Date()));
});

app.get('/api/stats', (req, res) => {
  res.json(computeStats(loadBooks()));
});

app.listen(PORT, () => {
  const line = `  ║   http://localhost:${PORT}   ║`;
  const bar = '  ' + '═'.repeat(line.length - 2);
  console.log(bar);
  console.log(line);
  console.log(bar);
  console.log('  DailyPage server up. POST a PDF to /api/books');
});
