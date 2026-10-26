import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DOCUMENT_OPTIONS, PdfReadError, parsePdfBuffer } from '../src/pdf.js';
import { makePdf } from './helpers/makePdf.js';
import { makeTestApp } from './helpers/tmpApp.js';

const LINES = [
  'The Quiet Workshop',
  '',
  'Write down three priorities each morning before you open your inbox.',
  'Walk for 20 minutes after lunch so the afternoon slump has less to grab.',
  'Schedule one hour of uninterrupted work tomorrow and protect it from meetings.',
];

describe('parsePdfBuffer', () => {
  it('reads text, page count and metadata from a synthetic PDF', async () => {
    const parsed = await parsePdfBuffer(makePdf([LINES, ['Second page.']], { title: 'Synthetic' }));
    expect(parsed.numpages).toBe(2);
    expect(parsed.info.Title).toBe('Synthetic');
    expect(parsed.text).toContain('Walk for 20 minutes after lunch');
    expect(parsed.text).toContain('Second page.');
  });

  it('parses a small file read from disk, which Node returns as a pooled slice', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dailypage-pdf-'));
    try {
      const file = path.join(dir, 'small.pdf');
      fs.writeFileSync(file, makePdf(LINES));
      const buf = fs.readFileSync(file);
      // Allocate first so this read cannot start at offset 0 of a fresh pool.
      Buffer.allocUnsafe(16);
      const pooled = Buffer.concat([Buffer.allocUnsafe(8), buf]).subarray(8);
      expect(pooled.byteOffset).toBeGreaterThan(0);
      const parsed = await parsePdfBuffer(pooled);
      expect(parsed.text).toContain('Write down three priorities');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('turns off code generation in the pdf.js that parses uploads', async () => {
    expect(DOCUMENT_OPTIONS.isEvalSupported).toBe(false);
    const ctor = vi.spyOn(globalThis, 'Function');
    try {
      const parsed = await parsePdfBuffer(makePdf(LINES));
      expect(parsed.text).toContain('Write down three priorities');
      expect(ctor).not.toHaveBeenCalled();
    } finally {
      ctor.mockRestore();
    }
  });

  it('keeps the spaces between words that the PDF places apart without a space', async () => {
    const parsed = await parsePdfBuffer(
      makePdf([[['Walk', 'for', '20', 'minutes', 'after', 'lunch.'], 'Then write it down.']]),
    );
    expect(parsed.text).toBe('Walk for 20 minutes after lunch.\nThen write it down.');
  });

  it('separates pages with a blank line', async () => {
    const parsed = await parsePdfBuffer(makePdf([['First page.'], ['Second page.']]));
    expect(parsed.text).toBe('First page.\n\nSecond page.');
  });

  it('rejects bytes that are not a PDF', async () => {
    await expect(parsePdfBuffer(Buffer.from('plain text, not a pdf'))).rejects.toThrow(
      PdfReadError,
    );
  });

  it('wraps a truncated PDF in PdfReadError and keeps the cause', async () => {
    const truncated = makePdf(LINES).subarray(0, 300);
    const err = await parsePdfBuffer(truncated).catch((e) => e);
    expect(err).toBeInstanceOf(PdfReadError);
    expect(err.status).toBe(422);
    expect(err.cause.name).toBe('InvalidPDFException');
  });
});

describe('POST /api/books with a real PDF', () => {
  let ctx;
  afterEach(() => ctx?.cleanup());

  it('extracts actions from an uploaded synthetic PDF end to end', async () => {
    ctx = makeTestApp();
    const res = await request(ctx.app)
      .post('/api/books')
      .attach('pdf', makePdf(LINES, { title: 'Synthetic Guide' }), 'guide.pdf');
    expect(res.status).toBe(200);
    expect(res.body.title).toBe('Synthetic Guide');
    expect(res.body.pages).toBe(1);
    expect(res.body.actions.map((a) => a.text)).toEqual([
      'Write down three priorities each morning before you open your inbox.',
      'Schedule one hour of uninterrupted work tomorrow and protect it from meetings.',
      'Walk for 20 minutes after lunch so the afternoon slump has less to grab.',
    ]);
  });

  it('keeps word spacing in actions from a PDF that positions each word', async () => {
    ctx = makeTestApp();
    // The title and the blank line stay plain strings, as in a Word export.
    const lines = LINES.map((line, i) => (i < 2 ? line : line.split(' ')));
    const res = await request(ctx.app)
      .post('/api/books')
      .attach('pdf', makePdf(lines, { title: 'Spaced Guide' }), 'spaced.pdf');
    expect(res.status).toBe(200);
    expect(res.body.actions.map((a) => a.text)).toContain(
      'Write down three priorities each morning before you open your inbox.',
    );
  });

  it('answers 422 for a damaged PDF and stores nothing', async () => {
    ctx = makeTestApp();
    const res = await request(ctx.app)
      .post('/api/books')
      .attach('pdf', makePdf(LINES).subarray(0, 300), 'damaged.pdf');
    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      error: 'Could not read this PDF. It may be damaged or password-protected.',
    });
    expect(ctx.store.load()).toEqual([]);
  });
});
