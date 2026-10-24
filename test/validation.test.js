import fs from 'node:fs';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_AUTHOR_LENGTH,
  MAX_TITLE_LENGTH,
  ValidationError,
  looksLikePdf,
  parseOrThrow,
  triedBodySchema,
  uploadFieldsSchema,
} from '../src/validation.js';
import { makeTestApp, seedBook } from './helpers/tmpApp.js';

const TEXT = 'Write one honest sentence about your week in a notebook tonight.';

describe('uploadFieldsSchema', () => {
  it('trims title and author', () => {
    expect(uploadFieldsSchema.parse({ title: '  Walden ', author: ' H. D. Thoreau ' })).toEqual({
      title: 'Walden',
      author: 'H. D. Thoreau',
    });
  });

  it('turns blank or missing fields into undefined', () => {
    expect(uploadFieldsSchema.parse({ title: '   ', author: '' })).toEqual({
      title: undefined,
      author: undefined,
    });
    expect(uploadFieldsSchema.parse({})).toEqual({ title: undefined, author: undefined });
  });

  it('rejects over-long fields', () => {
    expect(uploadFieldsSchema.safeParse({ title: 'x'.repeat(MAX_TITLE_LENGTH + 1) }).success).toBe(
      false,
    );
    expect(
      uploadFieldsSchema.safeParse({ author: 'x'.repeat(MAX_AUTHOR_LENGTH + 1) }).success,
    ).toBe(false);
  });

  it('rejects a field sent twice, which multer turns into an array', () => {
    expect(uploadFieldsSchema.safeParse({ title: ['a', 'b'] }).success).toBe(false);
  });
});

describe('triedBodySchema', () => {
  it('defaults to marking tried', () => {
    expect(triedBodySchema.parse({})).toEqual({ undo: false });
    expect(triedBodySchema.parse(undefined)).toEqual({ undo: false });
  });

  it('accepts a boolean undo', () => {
    expect(triedBodySchema.parse({ undo: true })).toEqual({ undo: true });
  });

  it('rejects a string undo instead of treating "false" as true', () => {
    expect(triedBodySchema.safeParse({ undo: 'false' }).success).toBe(false);
  });
});

describe('looksLikePdf', () => {
  it('finds the header at the start or after leading junk', () => {
    expect(looksLikePdf(Buffer.from('%PDF-1.7\n'))).toBe(true);
    expect(looksLikePdf(Buffer.concat([Buffer.alloc(500), Buffer.from('%PDF-1.4')]))).toBe(true);
  });

  it('rejects files without a header in the first 1024 bytes', () => {
    expect(looksLikePdf(Buffer.from('PK\u0003\u0004 a zip file'))).toBe(false);
    expect(looksLikePdf(Buffer.concat([Buffer.alloc(1024), Buffer.from('%PDF-1.4')]))).toBe(false);
  });
});

describe('parseOrThrow', () => {
  it('returns parsed data', () => {
    expect(parseOrThrow(triedBodySchema, { undo: true })).toEqual({ undo: true });
  });

  it('throws a 400 ValidationError naming the field', () => {
    const err = (() => {
      try {
        parseOrThrow(triedBodySchema, { undo: 1 });
      } catch (e) {
        return e;
      }
    })();
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.status).toBe(400);
    expect(err.message).toMatch(/^undo: /);
  });
});

describe('route validation', () => {
  let ctx;
  afterEach(() => ctx?.cleanup());

  it('returns 415 and skips the parser for a file that is not a PDF', async () => {
    const parsePdf = vi.fn();
    ctx = makeTestApp({ parsePdf });
    const res = await request(ctx.app)
      .post('/api/books')
      .attach('pdf', Buffer.from('just some text'), 'notes.pdf');
    expect(res.status).toBe(415);
    expect(res.body).toEqual({ error: 'File is not a PDF' });
    expect(parsePdf).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(fs.readdirSync(ctx.uploadDir)).toEqual([]));
  });

  it('returns 400 for an over-long title and stores nothing', async () => {
    ctx = makeTestApp({ parsePdf: async () => ({ text: TEXT, numpages: 1 }) });
    const res = await request(ctx.app)
      .post('/api/books')
      .field('title', 'x'.repeat(MAX_TITLE_LENGTH + 1))
      .attach('pdf', Buffer.from('%PDF-1.4'), 'notes.pdf');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/^title: /);
    expect(ctx.store.load()).toEqual([]);
  });

  it('falls back to PDF metadata when the typed title is blank', async () => {
    ctx = makeTestApp({
      parsePdf: async () => ({ text: TEXT, numpages: 1, info: { Title: 'Deep Notes' } }),
    });
    const res = await request(ctx.app)
      .post('/api/books')
      .field('title', '   ')
      .attach('pdf', Buffer.from('%PDF-1.4'), 'deep-notes.pdf');
    expect(res.status).toBe(200);
    expect(res.body.title).toBe('Deep Notes');
  });

  it('returns 400 when undo is not a boolean and leaves the action alone', async () => {
    ctx = makeTestApp();
    seedBook(ctx.store);
    const res = await request(ctx.app)
      .post('/api/books/book-1/actions/act-1/tried')
      .send({ undo: 'yes' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/^undo: /);
    expect(ctx.store.load()[0].actions[0].tried).toBe(false);
  });
});
