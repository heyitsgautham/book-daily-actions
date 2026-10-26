import { describe, expect, it, vi } from 'vitest';
import {
  SERVICES,
  PLAN_KEY,
  BOOKS_KEY,
  loadStore,
  savedPlan,
  item,
  currentStorage,
} from './storeHarness.js';

describe('addBook', () => {
  const PAGES = [
    {
      page: 1,
      text: 'Walk outside for ten minutes every morning before you start work. '.repeat(20),
    },
    { page: 2, text: 'Write down three things you want to finish before lunch today. '.repeat(20) },
  ];

  async function setup() {
    const ctx = await loadStore({ [BOOKS_KEY]: '[]' });
    const pdf = await import(`${SERVICES}/pdf.js`);
    const covers = await import(`${SERVICES}/covers.js`);
    const vectors = await import(`${SERVICES}/vectorStore.js`);
    pdf.readPdfPages.mockResolvedValue({ pages: PAGES, numpages: 2 });
    ctx.gemini.embedBatch.mockImplementation(async (texts) =>
      texts.map(() => new Float32Array([1, 0])),
    );
    return { ...ctx, pdf, covers, vectors };
  }

  it('indexes the PDF and saves the book without waiting for its cover', async () => {
    const { store, covers, vectors } = await setup();
    let answerCover;
    covers.fetchCoverUrl.mockReturnValue(new Promise((resolve) => (answerCover = resolve)));
    const phases = [];

    const book = await store.addBook({ name: 'notes.pdf' }, ' Field Notes ', 'A. Writer', (p) =>
      phases.push(p.phase),
    );

    expect(book).toMatchObject({
      title: 'Field Notes',
      author: 'A. Writer',
      pages: 2,
      indexed: true,
    });
    expect(book.coverUrl).toBe('');
    expect(book.chunks).toBeGreaterThan(0);
    expect(vectors.putChunks).toHaveBeenCalledWith(book.id, expect.any(Array), expect.any(Array));
    expect(phases.at(-1)).toBe('done');
    expect(store.getBooks().map((b) => b.id)).toEqual([book.id]);

    answerCover('https://covers.example/1.jpg');
    await vi.waitFor(() =>
      expect(store.getBook(book.id).coverUrl).toBe('https://covers.example/1.jpg'),
    );
    expect(JSON.parse(currentStorage().getItem(BOOKS_KEY))[0].coverUrl).toBe(
      'https://covers.example/1.jpg',
    );
  });

  it('keeps a book removed before its cover arrives removed', async () => {
    const { store, covers } = await setup();
    let answerCover;
    covers.fetchCoverUrl.mockReturnValue(new Promise((resolve) => (answerCover = resolve)));
    const book = await store.addBook({ name: 'notes.pdf' }, 'Field Notes', '');
    await store.removeBook(book.id);
    answerCover('https://covers.example/1.jpg');
    await new Promise((r) => setTimeout(r, 0));
    expect(store.getBooks()).toEqual([]);
  });

  it('refuses a PDF with no text', async () => {
    const { store, pdf } = await setup();
    pdf.readPdfPages.mockResolvedValue({ pages: [{ page: 1, text: '' }], numpages: 1 });
    await expect(store.addBook({ name: 'scan.pdf' }, '', '')).rejects.toThrow(
      'Could not extract text from this PDF.',
    );
    expect(store.getBooks()).toEqual([]);
  });
});
describe('addSeedBook', () => {
  it('installs a seed once and returns the same book on a second tap', async () => {
    const { store } = await loadStore({ [BOOKS_KEY]: '[]' });
    const seeds = await import(`${SERVICES}/seeds.js`);
    seeds.listSeeds.mockResolvedValue({
      dim: 2,
      books: [{ slug: 'art-of-war', seedPath: 'x.json' }],
    });
    seeds.loadSeed.mockResolvedValue({
      title: 'The Art of War',
      author: 'Sun Tzu',
      pages: 130,
      coverPath: 'assets/covers/art-of-war.svg',
      chunks: [{ idx: 0, page: 1, text: 'All warfare is based on deception.' }],
      vectors: [new Float32Array([1, 0])],
    });
    const first = await store.addSeedBook('art-of-war');
    const second = await store.addSeedBook('art-of-war');
    expect(second).toBe(first);
    expect(seeds.loadSeed).toHaveBeenCalledTimes(1);
    expect(first).toMatchObject({ seedSlug: 'art-of-war', chunks: 1, indexed: true });
    await expect(store.addSeedBook('missing')).rejects.toThrow('Unknown seed: missing');
  });
});
describe('removeBook', () => {
  it("deletes the book's chunks and drops its items from today's plan", async () => {
    const plan = { date: '2026-03-10', items: [item('a'), item('b', { bookId: 'b2' })] };
    const { store } = await loadStore({ [PLAN_KEY]: JSON.stringify(plan) });
    const vectors = await import(`${SERVICES}/vectorStore.js`);
    await store.removeBook('b1');
    expect(vectors.deleteByBook).toHaveBeenCalledWith('b1');
    expect(store.getBooks().map((b) => b.id)).toEqual(['b2']);
    expect(savedPlan().items.map((it) => it.id)).toEqual(['b']);
  });
});
describe('cover retry at launch', () => {
  it('looks up covers again for books that have none', async () => {
    vi.resetModules();
    const covers = await import(`${SERVICES}/covers.js`);
    covers.fetchCoverUrl.mockImplementation(async (title) =>
      title === 'Half Read' ? 'https://covers.example/half.jpg' : '',
    );
    const { store } = await loadStore();
    expect(covers.fetchCoverUrl).toHaveBeenCalledWith('Half Read', '');
    await vi.waitFor(() =>
      expect(store.getBook('b2').coverUrl).toBe('https://covers.example/half.jpg'),
    );
  });
});
