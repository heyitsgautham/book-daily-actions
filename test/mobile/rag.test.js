import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../public-mobile/src/services/gemini.js', () => ({
  generateText: vi.fn(async () => 'a hypothetical passage'),
  embedOne: vi.fn(async () => new Float32Array([1, 0])),
  generateJson: vi.fn(),
}));
vi.mock('../../public-mobile/src/services/vectorStore.js', () => ({
  cosineTopK: vi.fn(),
}));

const gemini = await import('../../public-mobile/src/services/gemini.js');
const { cosineTopK } = await import('../../public-mobile/src/services/vectorStore.js');
const { alignToSources, buildDailyPlan } = await import('../../public-mobile/src/services/rag.js');

const text = (s) => `${s} is a passage long enough to be a real chunk of advice from the book.`;
const chunk = (bookId, n, score) => ({
  id: `${bookId}-${n}`,
  bookId,
  page: n,
  score,
  text: text(`${bookId} ${n}`),
});

const BOTH = ['A', 'B'];

// Two books, A scores higher than B on every chunk.
let SHELF;

beforeEach(() => {
  vi.clearAllMocks();
  SHELF = {
    A: [chunk('A', 1, 0.9), chunk('A', 2, 0.85), chunk('A', 3, 0.8)],
    B: [chunk('B', 1, 0.7), chunk('B', 2, 0.65)],
  };
  cosineTopK.mockImplementation(async (_vec, k, scope) => {
    if (!scope) return [...SHELF.A, ...SHELF.B].sort((x, y) => y.score - x.score).slice(0, k);
    return SHELF[scope[0]].slice(0, k);
  });
  gemini.generateJson.mockImplementation(async () => ({
    items: [1, 2, 3].map((i) => ({ action: ` Action ${i}. `, source_id: i })),
  }));
});

describe('buildDailyPlan', () => {
  it('takes one passage from each book before a second from any', async () => {
    const plan = await buildDailyPlan({
      routineTranscript: 'busy day',
      count: 3,
      scopeBookIds: BOTH,
    });
    expect(plan.items.map((i) => i.chunkId)).toEqual(['A-1', 'B-1', 'A-2']);
    expect(plan.items[0]).toMatchObject({
      action: 'Action 1.',
      bookId: 'A',
      page: 1,
      sourceQuote: text('A 1'),
    });
  });

  it('queries each book separately using the HyDE passage embedding', async () => {
    await buildDailyPlan({ routineTranscript: 'gym then work', count: 2, scopeBookIds: BOTH });
    expect(gemini.generateText.mock.calls[0][0]).toContain('given that gym then work');
    expect(gemini.embedOne).toHaveBeenCalledWith('a hypothetical passage', 'RETRIEVAL_QUERY');
    const scopes = cosineTopK.mock.calls.map((c) => c[2]);
    expect(scopes).toEqual(expect.arrayContaining([['A'], ['B']]));
  });

  it('uses a default routine when the transcript is blank', async () => {
    const plan = await buildDailyPlan({ routineTranscript: '   ', count: 1 });
    expect(plan.transcript).toMatch(/surprise me/);
  });

  it('skips excluded chunks, low scores and Gutenberg boilerplate', async () => {
    SHELF.B = [
      {
        ...chunk('B', 1, 0.9),
        text: 'This Etext has been prepared and released by Project Gutenberg.',
      },
      chunk('B', 2, 0.4),
      chunk('B', 3, 0.7),
    ];
    const plan = await buildDailyPlan({
      routineTranscript: 'x',
      count: 3,
      scopeBookIds: BOTH,
      excludeChunkIds: new Set(['A-1']),
    });
    const ids = plan.items.map((i) => i.chunkId);
    expect(ids).not.toContain('A-1');
    expect(ids).not.toContain('B-1');
    expect(ids).not.toContain('B-2');
    expect(ids).toContain('B-3');
  });

  it('finds every book on the shelf when no scope is given', async () => {
    const plan = await buildDailyPlan({ routineTranscript: 'x', count: 2 });
    expect(plan.items.map((i) => i.bookId)).toEqual(['A', 'B']);
  });

  it('only searches the books in scope', async () => {
    await buildDailyPlan({ routineTranscript: 'x', count: 2, scopeBookIds: ['B'] });
    expect(cosineTopK.mock.calls.every((c) => c[2]?.[0] === 'B')).toBe(true);
  });

  it('drops sources Gemini wrote nothing for instead of showing blank cards', async () => {
    gemini.generateJson.mockResolvedValue({ items: [{ action: 'Only one', source_id: 1 }] });
    const plan = await buildDailyPlan({ routineTranscript: 'x', count: 3 });
    expect(plan.items.map((i) => i.action)).toEqual(['Only one']);
  });

  it('puts each action on the passage named by its source_id', async () => {
    gemini.generateJson.mockResolvedValue({
      items: [
        { action: 'From the second source.', source_id: 2 },
        { action: 'From the first source.', source_id: 1 },
      ],
    });
    const plan = await buildDailyPlan({ routineTranscript: 'x', count: 2 });
    expect(plan.items.map((i) => [i.chunkId, i.action])).toEqual([
      ['A-1', 'From the first source.'],
      ['B-1', 'From the second source.'],
    ]);
  });

  it('fails clearly on an empty shelf', async () => {
    cosineTopK.mockResolvedValue([]);
    await expect(buildDailyPlan({ routineTranscript: 'x' })).rejects.toThrow(
      'No book chunks available. Add a book first.',
    );
    expect(gemini.generateJson).not.toHaveBeenCalled();
  });
});

describe('alignToSources', () => {
  const sources = [1, 2, 3].map((sid) => ({ sid, chunk: chunk('A', sid, 0.9) }));

  it('falls back to position when the reply has no source_ids', () => {
    const items = alignToSources(
      { items: [{ action: 'First.' }, { action: 'Second.' }] },
      sources,
      3,
    );
    expect(items.map((i) => [i.chunkId, i.action])).toEqual([
      ['A-1', 'First.'],
      ['A-2', 'Second.'],
    ]);
  });

  it('ignores a reply that is not a list of items', () => {
    expect(alignToSources({ items: 'nope' }, sources, 3)).toEqual([]);
    expect(alignToSources(null, sources, 3)).toEqual([]);
  });

  it('keeps the first action given for a repeated source_id', () => {
    const raw = {
      items: [
        { action: 'Keep me.', source_id: 1 },
        { action: 'Not me.', source_id: 1 },
      ],
    };
    expect(alignToSources(raw, sources, 3).map((i) => i.action)).toEqual(['Keep me.']);
  });
});
