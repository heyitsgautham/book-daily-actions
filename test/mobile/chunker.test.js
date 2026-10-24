import { describe, expect, it } from 'vitest';
import { chunkPages } from '../../public-mobile/src/services/chunker.js';

const sentence = (n) => `Sentence number ${n} says something worth keeping in the notes. `;
const paragraph = (from, count) =>
  Array.from({ length: count }, (_, i) => sentence(from + i))
    .join('')
    .trim();

describe('chunkPages', () => {
  it('keeps a short page as one chunk tagged with its page number', () => {
    const text = paragraph(1, 2);
    expect(chunkPages([{ page: 3, text }])).toEqual([{ idx: 0, page: 3, text }]);
  });

  it('numbers chunks across pages and never merges two pages', () => {
    const chunks = chunkPages([
      { page: 1, text: paragraph(1, 2) },
      { page: 2, text: paragraph(10, 2) },
    ]);
    expect(chunks.map((c) => [c.idx, c.page])).toEqual([
      [0, 1],
      [1, 2],
    ]);
    expect(chunks[1].text).not.toContain('number 1 ');
  });

  it('splits long pages on paragraph breaks, within size plus overlap', () => {
    const text = [paragraph(1, 8), paragraph(20, 8), paragraph(40, 8)].join('\n\n');
    const chunks = chunkPages([{ page: 1, text }], { size: 600, overlap: 100 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(700);
  });

  it('carries the tail of the previous chunk into the next one', () => {
    const text = [paragraph(1, 8), paragraph(20, 8)].join('\n\n');
    const [first, second] = chunkPages([{ page: 1, text }], { size: 600, overlap: 50 });
    const tail = first.text.slice(-30);
    expect(second.text).toContain(tail);
  });

  it('falls back to splitting on words when a page has no breaks', () => {
    const text = Array.from({ length: 400 }, (_, i) => `word${i}`).join(' ');
    const chunks = chunkPages([{ page: 1, text }], { size: 300, overlap: 1 });
    expect(chunks.length).toBeGreaterThan(5);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(301);
  });

  it('drops blank pages and short orphan lines like page numbers', () => {
    expect(
      chunkPages([
        { page: 1, text: '   ' },
        { page: 2, text: '42' },
        { page: 3, text: undefined },
      ]),
    ).toEqual([]);
  });

  it('collapses runs of spaces and tabs', () => {
    const [chunk] = chunkPages([{ page: 1, text: `${paragraph(1, 2)}\t\t  end.` }]);
    expect(chunk.text).not.toMatch(/[ \t]{2,}/);
  });
});
