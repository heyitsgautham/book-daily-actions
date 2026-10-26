import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createMetrics } from '../src/metrics.js';
import { makePdf } from './helpers/makePdf.js';
import { makeTestApp, seedBook } from './helpers/tmpApp.js';

let ctx;
afterEach(() => ctx?.cleanup());

// Returns the value of one sample line, such as
// http_requests_total{method="GET",route="/api/books",status="200"}.
function sample(text, name, labels) {
  const want = Object.entries(labels).map(([k, v]) => `${k}="${v}"`);
  const line = text
    .split('\n')
    .find((l) => l.startsWith(`${name}{`) && want.every((w) => l.includes(w)));
  return line === undefined ? undefined : Number(line.split(' ').pop());
}

describe('GET /metrics', () => {
  it('serves the Prometheus text format', async () => {
    ctx = makeTestApp();
    const res = await request(ctx.app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/plain;.*version=0\.0\.4/);
    expect(res.text).toContain('# TYPE http_requests_total counter');
    expect(res.text).toContain('# TYPE http_request_duration_seconds histogram');
  });

  it('answers a JSON 500 when collecting the metrics fails, instead of hanging', async () => {
    const metrics = createMetrics();
    metrics.registry.metrics = () => Promise.reject(new Error('collector broke'));
    ctx = makeTestApp({ metrics });
    const res = await request(ctx.app).get('/metrics').timeout(2000);
    expect(res.status).toBe(500);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.body).toEqual({ error: 'Internal server error', requestId: expect.any(String) });
  });

  it('counts requests by route pattern and status, not raw URL', async () => {
    ctx = makeTestApp();
    seedBook(ctx.store);
    await request(ctx.app).get('/api/books/book-1');
    await request(ctx.app).get('/api/books/missing');
    await request(ctx.app).get('/api/books');
    await request(ctx.app).get('/api/books');
    await request(ctx.app).get('/api/nothing-here');
    const { text } = await request(ctx.app).get('/metrics');

    const count = (route, status) =>
      sample(text, 'http_requests_total', { method: 'GET', route, status });
    expect(count('/api/books', 200)).toBe(2);
    expect(count('/api/books/:id', 200)).toBe(1);
    expect(count('/api/books/:id', 404)).toBe(1);
    expect(count('unmatched', 404)).toBe(1);
    expect(text).not.toContain('book-1');
    expect(text).not.toContain('nothing-here');
    expect(
      sample(text, 'http_request_duration_seconds_count', { method: 'GET', route: '/api/books' }),
    ).toBe(2);
  });

  it('labels every series with the service name', async () => {
    ctx = makeTestApp();
    await request(ctx.app).get('/api/stats');
    const { text } = await request(ctx.app).get('/metrics');
    expect(sample(text, 'http_requests_total', { service: 'dailypage', status: 200 })).toBe(1);
  });

  it('counts uploads by outcome', async () => {
    ctx = makeTestApp({ maxUploadBytes: 64 * 1024 });
    const pdf = makePdf([
      'Walk outside for ten minutes every morning before work.',
      'Write down three things you want to finish today.',
    ]);
    await request(ctx.app).post('/api/books').attach('pdf', pdf, 'a.pdf');
    await request(ctx.app).post('/api/books').attach('pdf', Buffer.from('nope'), 'b.pdf');
    await request(ctx.app)
      .post('/api/books')
      .attach('pdf', Buffer.alloc(64 * 1024 + 1), 'big.pdf');
    const { text } = await request(ctx.app).get('/metrics');
    expect(sample(text, 'dailypage_uploads_total', { outcome: 'added' })).toBe(1);
    expect(sample(text, 'dailypage_uploads_total', { outcome: 'rejected' })).toBe(2);
    expect(sample(text, 'dailypage_uploads_total', { outcome: 'failed' })).toBeUndefined();
  });

  it('counts errors that end as a 500', async () => {
    ctx = makeTestApp();
    const store = {
      file: ctx.store.file,
      load() {
        throw new Error('disk on fire');
      },
    };
    const app = createApp({ store, uploadDir: ctx.uploadDir });
    await request(app).get('/api/stats');
    await request(app).get('/api/today');
    const { text } = await request(app).get('/metrics');
    expect(text).toMatch(/^dailypage_unhandled_errors_total\{service="dailypage"\} 2$/m);
  });

  it('adds process metrics when asked', async () => {
    const metrics = createMetrics({ processMetrics: true });
    ctx = makeTestApp({ metrics });
    const { text } = await request(ctx.app).get('/metrics');
    expect(text).toContain('process_resident_memory_bytes');
    expect(text).toContain('nodejs_eventloop_lag_seconds');
  });
});
