import fs from 'node:fs';
import { Writable } from 'node:stream';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { ShelfReadError } from '../src/bookStore.js';
import { createLogger } from '../src/logger.js';
import { makePdf } from './helpers/makePdf.js';
import { makeTestApp } from './helpers/tmpApp.js';

let ctx;
afterEach(() => ctx?.cleanup());

// Collects every JSON line the logger writes.
function captureLogger() {
  const lines = [];
  const destination = new Writable({
    write(chunk, _enc, done) {
      lines.push(...chunk.toString().trim().split('\n').map(JSON.parse));
      done();
    },
  });
  return { logger: createLogger({ level: 'info', destination }), lines };
}

describe('GET /healthz', () => {
  it('reports ok while the shelf file is readable and writable', async () => {
    ctx = makeTestApp();
    const res = await request(ctx.app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', uptimeSeconds: expect.any(Number) });
  });

  it('returns 503 when the shelf file is gone', async () => {
    ctx = makeTestApp();
    fs.rmSync(ctx.store.file);
    const res = await request(ctx.app).get('/healthz');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'error', error: 'Shelf file not accessible' });
  });

  it('returns 503 when the shelf file is not valid JSON', async () => {
    ctx = makeTestApp();
    fs.writeFileSync(ctx.store.file, '[{"id": "kept",');
    const res = await request(ctx.app).get('/healthz');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'error', error: 'Shelf file is not valid JSON' });
  });

  it('is not written to the request log', async () => {
    const { logger, lines } = captureLogger();
    ctx = makeTestApp({ logger });
    await request(ctx.app).get('/healthz');
    await request(ctx.app).get('/api/books');
    expect(lines.map((l) => l.req?.url)).toEqual(['/api/books']);
  });
});

describe('error responses', () => {
  it('logs each request as structured JSON', async () => {
    const { logger, lines } = captureLogger();
    ctx = makeTestApp({ logger });
    await request(ctx.app).get('/api/stats');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      service: 'dailypage',
      msg: 'request completed',
      req: { method: 'GET', url: '/api/stats' },
      res: { statusCode: 200 },
    });
  });

  it('returns 413 as JSON when the PDF is over the size limit', async () => {
    ctx = makeTestApp({ maxUploadBytes: 1024 * 1024 });
    const res = await request(ctx.app)
      .post('/api/books')
      .attach('pdf', Buffer.alloc(1024 * 1024 + 1), 'big.pdf');
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'PDF is larger than 1 MB' });
  });

  it('returns 400 as JSON for an upload under the wrong field name', async () => {
    ctx = makeTestApp();
    const res = await request(ctx.app)
      .post('/api/books')
      .attach('file', Buffer.from('%PDF-1.4'), 'x.pdf');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Send the PDF in a form field named "pdf"' });
  });

  it('answers 400 for a multipart body cut off before its final boundary', async () => {
    // CVE-2025-7338: multer before 2.0.2 crashed the whole process on this body.
    ctx = makeTestApp();
    const body = [
      '------FormBoundary',
      'Content-Disposition: form-data; name="pdf"; filename=""',
      'Content-Type: application/octet-stream',
      '',
      '',
      '------FormBoundar',
    ].join('\r\n');
    const res = await request(ctx.app)
      .post('/api/books')
      .set('Content-Type', 'multipart/form-data; boundary=----FormBoundary')
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Malformed upload: Unexpected end of form' });
    const health = await request(ctx.app).get('/healthz');
    expect(health.status).toBe(200);
  });

  it('answers 400 for a file part with an empty field name', async () => {
    // CVE-2025-47935 family: empty field names crashed multer before 2.0.1.
    ctx = makeTestApp();
    const body = [
      '--b',
      'Content-Disposition: form-data; name=""; filename="a.pdf"',
      'Content-Type: application/pdf',
      '',
      '%PDF-1.4',
      '--b--',
      '',
    ].join('\r\n');
    const res = await request(ctx.app)
      .post('/api/books')
      .set('Content-Type', 'multipart/form-data; boundary=b')
      .send(body);
    expect(res.status).toBe(400);
  });

  it('returns 400 for a malformed JSON body', async () => {
    ctx = makeTestApp();
    const res = await request(ctx.app)
      .post('/api/books/book-1/actions/act-1/tried')
      .set('Content-Type', 'application/json')
      .send('{"undo":');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Request body is not valid JSON' });
  });

  it('returns 413 for a JSON body over 2 MB', async () => {
    ctx = makeTestApp();
    const res = await request(ctx.app)
      .post('/api/books/book-1/actions/act-1/tried')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ pad: 'x'.repeat(2 * 1024 * 1024) }));
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'Request body is too large' });
  });

  it('returns JSON 404 for an unknown API route', async () => {
    ctx = makeTestApp();
    const res = await request(ctx.app).get('/api/nothing-here');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Unknown API route' });
  });

  it('logs the parser error when an upload fails', async () => {
    const { logger, lines } = captureLogger();
    ctx = makeTestApp({
      logger,
      parsePdf: async () => {
        throw new Error('bad XRef entry');
      },
    });
    await request(ctx.app).post('/api/books').attach('pdf', Buffer.from('%PDF-1.4'), 'b.pdf');
    const failure = lines.find((l) => l.msg === 'PDF processing failed');
    expect(failure).toMatchObject({ level: 50, file: 'b.pdf', err: { message: 'bad XRef entry' } });
  });

  describe('with a corrupt shelf file', () => {
    const CORRUPT = '[{"id": "kept", "title": "My notes",';
    const pdf = makePdf([
      'Walk outside for ten minutes every morning before work.',
      'Write down three things you want to finish today.',
    ]);

    it('rejects an upload with 503 and leaves the file untouched', async () => {
      ctx = makeTestApp();
      fs.writeFileSync(ctx.store.file, CORRUPT);
      const res = await request(ctx.app).post('/api/books').attach('pdf', pdf, 'a.pdf');
      expect(res.status).toBe(503);
      expect(res.body).toEqual({
        error: 'books.json is not a valid JSON array. Fix or move it, then retry.',
      });
      expect(fs.readFileSync(ctx.store.file, 'utf-8')).toBe(CORRUPT);
    });

    it('answers reads and deletes with 503 instead of an empty shelf', async () => {
      const { logger, lines } = captureLogger();
      ctx = makeTestApp({ logger });
      fs.writeFileSync(ctx.store.file, CORRUPT);
      expect((await request(ctx.app).get('/api/books')).status).toBe(503);
      expect((await request(ctx.app).delete('/api/books/kept')).status).toBe(503);
      expect(fs.readFileSync(ctx.store.file, 'utf-8')).toBe(CORRUPT);
      expect(lines.filter((l) => l.msg === 'shelf file unreadable')).toHaveLength(2);
    });
  });

  it('hides internal error details behind a generic 500 and logs them', async () => {
    const { logger, lines } = captureLogger();
    ctx = makeTestApp({ logger });
    const store = {
      file: ctx.store.file,
      load() {
        throw new Error('disk on fire');
      },
    };
    const app = createApp({
      store,
      uploadDir: ctx.uploadDir,
      logger,
    });
    const res = await request(app).get('/api/stats');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error', requestId: expect.any(String) });
    expect(lines.find((l) => l.msg === 'unhandled error').err.message).toBe('disk on fire');
  });
});

describe('error reporting', () => {
  function fakeReporter() {
    return { enabled: true, capture: vi.fn(), flush: vi.fn(async () => true) };
  }

  it('reports an error answered with a 500, tagged with its request id', async () => {
    ctx = makeTestApp();
    const errorReporter = fakeReporter();
    const store = {
      file: ctx.store.file,
      load() {
        throw new Error('disk on fire');
      },
    };
    const app = createApp({ store, uploadDir: ctx.uploadDir, errorReporter });
    await request(app).get('/api/stats').set('X-Request-Id', 'trace-7');
    expect(errorReporter.capture).toHaveBeenCalledTimes(1);
    const [err, context] = errorReporter.capture.mock.calls[0];
    expect(err.message).toBe('disk on fire');
    expect(context).toEqual({ requestId: 'trace-7', route: 'GET /api/stats' });
  });

  it('reports a PDF that fails with an unexpected error', async () => {
    const errorReporter = fakeReporter();
    ctx = makeTestApp({
      errorReporter,
      parsePdf: async () => {
        throw new TypeError('parser bug');
      },
    });
    const res = await request(ctx.app)
      .post('/api/books')
      .attach('pdf', Buffer.from('%PDF-1.4 tiny'), 'book.pdf');
    expect(res.status).toBe(500);
    expect(errorReporter.capture).toHaveBeenCalledWith(expect.any(TypeError), {
      requestId: res.body.requestId,
      route: 'POST /api/books',
    });
  });

  it('reports a damaged shelf file, which needs someone to fix it', async () => {
    const errorReporter = fakeReporter();
    ctx = makeTestApp({ errorReporter });
    fs.writeFileSync(ctx.store.file, '[{"id": "half-written",');
    const res = await request(ctx.app).get('/api/books').set('X-Request-Id', 'trace-9');
    expect(res.status).toBe(503);
    expect(errorReporter.capture).toHaveBeenCalledWith(expect.any(ShelfReadError), {
      requestId: 'trace-9',
      route: 'GET /api/books',
    });
  });

  it('leaves client errors and unreadable PDFs out', async () => {
    const errorReporter = fakeReporter();
    ctx = makeTestApp({ errorReporter });
    await request(ctx.app).get('/api/books/missing');
    await request(ctx.app).post('/api/books/x/actions/y/tried').send('{bad').type('json');
    await request(ctx.app)
      .post('/api/books')
      .attach('pdf', Buffer.from('%PDF-1.4 not really'), 'broken.pdf');
    expect(errorReporter.capture).not.toHaveBeenCalled();
  });
});

describe('request ids', () => {
  it('sends a fresh X-Request-Id and logs the request under it', async () => {
    const { logger, lines } = captureLogger();
    ctx = makeTestApp({ logger });
    const res = await request(ctx.app).get('/api/books');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(lines[0].req.id).toBe(res.headers['x-request-id']);
  });

  it("reuses a caller's plain X-Request-Id", async () => {
    ctx = makeTestApp();
    const res = await request(ctx.app).get('/api/books').set('X-Request-Id', 'proxy-42.a');
    expect(res.headers['x-request-id']).toBe('proxy-42.a');
  });

  it('replaces an X-Request-Id that is too long or has odd characters', async () => {
    ctx = makeTestApp();
    for (const bad of ['x'.repeat(129), 'a b', '<script>']) {
      const res = await request(ctx.app).get('/api/books').set('X-Request-Id', bad);
      expect(res.headers['x-request-id']).not.toBe(bad);
      expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it('puts the request id in a 500 body so a user can quote it', async () => {
    const { logger, lines } = captureLogger();
    ctx = makeTestApp({ logger });
    const store = {
      file: ctx.store.file,
      load() {
        throw new Error('disk on fire');
      },
    };
    const app = createApp({ store, uploadDir: ctx.uploadDir, logger });
    const res = await request(app).get('/api/stats').set('X-Request-Id', 'trace-1');
    expect(res.body.requestId).toBe('trace-1');
    expect(lines.find((l) => l.msg === 'unhandled error').req.id).toBe('trace-1');
  });
});

describe('upload rate limit', () => {
  it('answers 429 once a client passes its uploads per minute, before saving the file', async () => {
    const { logger, lines } = captureLogger();
    ctx = makeTestApp({ uploadsPerMinute: 2, logger });
    const send = () =>
      request(ctx.app).post('/api/books').attach('pdf', Buffer.from('not a pdf'), 'x.pdf');
    expect((await send()).status).toBe(415);
    expect((await send()).status).toBe(415);
    const limited = await send();
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ error: 'Too many uploads. Wait a minute and try again.' });
    expect(limited.headers['ratelimit-policy']).toMatch(/^"2-in-1min"; q=2; w=60/);
    // The two accepted uploads delete their temp files asynchronously. A
    // refused upload never reaches multer, so nothing is left once they finish.
    await vi.waitFor(() => expect(fs.readdirSync(ctx.uploadDir)).toEqual([]));
    expect(lines.find((l) => l.msg === 'upload rate limit hit')).toMatchObject({ limit: 2 });
  });

  it('leaves the read-only API alone', async () => {
    ctx = makeTestApp({ uploadsPerMinute: 1 });
    for (let i = 0; i < 5; i++) {
      expect((await request(ctx.app).get('/api/books')).status).toBe(200);
    }
  });
});
