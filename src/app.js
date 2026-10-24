// Express app factory. Everything with side effects (storage, upload folder,
// PDF parser, clock) is passed in, so tests can run the real routes against a
// temporary directory.

import fs from 'node:fs';
import express from 'express';
import multer from 'multer';
import { computeStats, createBook, pickToday, setTried } from './books.js';
import { extractActions, guessTitle } from './extract.js';
import { parsePdfBuffer } from './pdf.js';

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export function createApp({
  store,
  uploadDir,
  staticDir,
  parsePdf = parsePdfBuffer,
  now = () => new Date(),
}) {
  fs.mkdirSync(uploadDir, { recursive: true });

  const app = express();
  app.use(express.json({ limit: '2mb' }));
  if (staticDir) app.use(express.static(staticDir));

  const upload = multer({
    dest: uploadDir,
    limits: { fileSize: MAX_UPLOAD_BYTES },
  });

  app.post('/api/books', upload.single('pdf'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No PDF uploaded' });
    try {
      const buf = fs.readFileSync(req.file.path);
      const parsed = await parsePdf(buf);
      const title =
        (req.body.title && req.body.title.trim()) ||
        (parsed.info && parsed.info.Title) ||
        guessTitle(req.file.originalname, parsed.text);
      const author =
        (req.body.author && req.body.author.trim()) || (parsed.info && parsed.info.Author) || '';

      const actions = extractActions(parsed.text || '');
      if (!actions.length) {
        return res.status(422).json({ error: 'Could not extract actions from this PDF.' });
      }

      const book = createBook({ title, author, pages: parsed.numpages, actions, now: now() });

      const books = store.load();
      books.unshift(book);
      store.save(books);
      res.json(book);
    } catch (err) {
      console.error('upload err', err);
      res.status(500).json({ error: err.message || 'Failed to process PDF' });
    } finally {
      // The upload is only needed while parsing, whatever the outcome.
      fs.rm(req.file.path, { force: true }, () => {});
    }
  });

  app.get('/api/books', (req, res) => {
    res.json(store.load());
  });

  app.get('/api/books/:id', (req, res) => {
    const book = store.load().find((b) => b.id === req.params.id);
    if (!book) return res.status(404).json({ error: 'Not found' });
    res.json(book);
  });

  app.delete('/api/books/:id', (req, res) => {
    const books = store.load();
    store.save(books.filter((b) => b.id !== req.params.id));
    res.json({ ok: true });
  });

  app.post('/api/books/:id/actions/:actionId/tried', (req, res) => {
    const books = store.load();
    const book = books.find((b) => b.id === req.params.id);
    if (!book) return res.status(404).json({ error: 'Not found' });
    const action = book.actions.find((a) => a.id === req.params.actionId);
    if (!action) return res.status(404).json({ error: 'Action not found' });

    setTried(action, { undo: Boolean(req.body.undo), now: now() });
    store.save(books);
    res.json(action);
  });

  app.get('/api/today', (req, res) => {
    res.json(pickToday(store.load(), now()));
  });

  app.get('/api/stats', (req, res) => {
    res.json(computeStats(store.load()));
  });

  return app;
}
