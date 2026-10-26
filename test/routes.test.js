import fs from 'node:fs';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeTestApp, seedBook } from './helpers/tmpApp.js';
import { withTimezone } from './helpers/timezone.js';

const NOW = new Date('2026-03-10T12:00:00Z');
let ctx;

function setup(options) {
  ctx = makeTestApp({ now: () => NOW, ...options });
  return ctx;
}

afterEach(() => ctx?.cleanup());

describe('GET /api/books', () => {
  it('returns an empty list on a fresh shelf', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/books');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('returns stored books', async () => {
    const { app, store } = setup();
    seedBook(store);
    const res = await request(app).get('/api/books');
    expect(res.body.map((b) => b.id)).toEqual(['book-1']);
  });
});

describe('GET /api/books/:id', () => {
  it('returns one book', async () => {
    const { app, store } = setup();
    seedBook(store);
    const res = await request(app).get('/api/books/book-1');
    expect(res.status).toBe(200);
    expect(res.body.title).toBe('Field Notes');
  });

  it('returns 404 for an unknown id', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/books/missing');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not found' });
  });
});

describe('DELETE /api/books/:id', () => {
  it('removes the book from the shelf', async () => {
    const { app, store } = setup();
    seedBook(store);
    seedBook(store, { id: 'book-2' });
    const res = await request(app).delete('/api/books/book-1');
    expect(res.body).toEqual({ ok: true });
    expect(store.load().map((b) => b.id)).toEqual(['book-2']);
  });
});

describe('POST /api/books/:id/actions/:actionId/tried', () => {
  it('marks an action tried today and persists it', async () => {
    const { app, store } = setup();
    seedBook(store);
    const res = await request(app).post('/api/books/book-1/actions/act-1/tried').send({});
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 'act-1', tried: true, triedDates: ['2026-03-10'] });
    expect(store.load()[0].actions[0].tried).toBe(true);
  });

  it('records the local day of the pick it was shown on', async () => {
    // 01:30 on 11 March in India, still 10 March in UTC.
    await withTimezone('Asia/Kolkata', async () => {
      const { app, store } = setup({ now: () => new Date('2026-03-10T20:00:00Z') });
      seedBook(store);
      const res = await request(app).post('/api/books/book-1/actions/act-1/tried').send({});
      expect(res.body.triedDates).toEqual(['2026-03-11']);
    });
  });

  it('works without a JSON body', async () => {
    const { app, store } = setup();
    seedBook(store);
    const res = await request(app).post('/api/books/book-1/actions/act-1/tried');
    expect(res.body.tried).toBe(true);
  });

  it('undoes today with { undo: true }', async () => {
    const { app, store } = setup();
    seedBook(store);
    await request(app).post('/api/books/book-1/actions/act-1/tried').send({});
    const res = await request(app)
      .post('/api/books/book-1/actions/act-1/tried')
      .send({ undo: true });
    expect(res.body).toMatchObject({ tried: false, triedDates: [] });
  });

  it('returns 404 for an unknown book or action', async () => {
    const { app, store } = setup();
    seedBook(store);
    const noBook = await request(app).post('/api/books/nope/actions/act-1/tried').send({});
    expect(noBook.status).toBe(404);
    const noAction = await request(app).post('/api/books/book-1/actions/nope/tried').send({});
    expect(noAction.status).toBe(404);
    expect(noAction.body).toEqual({ error: 'Action not found' });
  });
});

describe('GET /api/today', () => {
  it('returns null on an empty shelf', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/today');
    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
  });

  it('returns the rotation pick for the injected clock', async () => {
    // Local noon on March 10th is day 69 everywhere; 69 % 2 = 1 picks act-2.
    const { app, store } = setup({ now: () => new Date(2026, 2, 10, 12) });
    seedBook(store);
    const res = await request(app).get('/api/today');
    expect(res.body.book).toEqual({ id: 'book-1', title: 'Field Notes', author: 'A. Writer' });
    expect(res.body.action.id).toBe('act-2');
  });
});

describe('GET /api/stats', () => {
  it('aggregates counters across the shelf', async () => {
    const { app, store } = setup();
    seedBook(store);
    await request(app).post('/api/books/book-1/actions/act-2/tried').send({});
    const res = await request(app).get('/api/stats');
    expect(res.body).toEqual({ books: 1, total: 2, tried: 1, sessions: 1, daysActive: 1 });
  });
});

describe('POST /api/books', () => {
  it('rejects a request with no file', async () => {
    const { app } = setup();
    const res = await request(app).post('/api/books').field('title', 'x');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'No PDF uploaded' });
  });

  it('stores a book built from the parsed text and form fields', async () => {
    const text = [
      'Write down three priorities each morning before you open your inbox.',
      'Walk for 20 minutes after lunch so the afternoon slump has less to grab.',
    ].join(' ');
    const { app, store } = setup({
      parsePdf: async () => ({ text, numpages: 4, info: { Title: 'From Metadata' } }),
    });
    const res = await request(app)
      .post('/api/books')
      .field('author', ' Test Author ')
      .attach('pdf', Buffer.from('%PDF-stub'), 'notes.pdf');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      title: 'From Metadata',
      author: 'Test Author',
      pages: 4,
      uploadedAt: NOW.toISOString(),
    });
    expect(res.body.actions.map((a) => a.text)).toEqual([
      'Write down three priorities each morning before you open your inbox.',
      'Walk for 20 minutes after lunch so the afternoon slump has less to grab.',
    ]);
    expect(store.load()[0].id).toBe(res.body.id);
  });

  it('prefers a typed title over PDF metadata', async () => {
    const { app } = setup({
      parsePdf: async () => ({
        text: 'Write one honest sentence about your week in a notebook tonight.',
        numpages: 1,
        info: { Title: 'Metadata Title' },
      }),
    });
    const res = await request(app)
      .post('/api/books')
      .field('title', 'Typed Title')
      .attach('pdf', Buffer.from('%PDF-stub'), 'notes.pdf');
    expect(res.body.title).toBe('Typed Title');
  });

  it('returns 422 when the PDF has no usable sentences', async () => {
    const { app, store } = setup({ parsePdf: async () => ({ text: 'Tiny.', numpages: 1 }) });
    const res = await request(app)
      .post('/api/books')
      .attach('pdf', Buffer.from('%PDF-stub'), 'empty.pdf');
    expect(res.status).toBe(422);
    expect(store.load()).toEqual([]);
  });

  it('returns a generic 500 when the parser fails unexpectedly', async () => {
    const { app } = setup({
      parsePdf: async () => {
        throw new Error('bad XRef entry');
      },
    });
    const res = await request(app)
      .post('/api/books')
      .attach('pdf', Buffer.from('%PDF-1.4 truncated'), 'broken.pdf');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Failed to process PDF', requestId: expect.any(String) });
  });

  it('deletes the temporary upload whether parsing succeeds or fails', async () => {
    let mode = 'ok';
    const { app, uploadDir } = setup({
      parsePdf: async () => {
        if (mode === 'throw') throw new Error('boom');
        if (mode === 'empty') return { text: '', numpages: 1 };
        return { text: 'Write one honest sentence about your week in a notebook tonight.' };
      },
    });
    for (const [m, status] of [
      ['ok', 200],
      ['empty', 422],
      ['throw', 500],
    ]) {
      mode = m;
      const res = await request(app)
        .post('/api/books')
        .attach('pdf', Buffer.from('%PDF-stub'), 'x.pdf');
      expect(res.status).toBe(status);
    }
    await vi.waitFor(() => expect(fs.readdirSync(uploadDir)).toEqual([]));
  });
});
