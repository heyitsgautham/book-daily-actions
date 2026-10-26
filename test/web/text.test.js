import { describe, expect, it } from 'vitest';
import { plural } from '../../public/text.js';

describe('plural', () => {
  it('uses the singular for exactly one', () => {
    expect(plural(1, 'page')).toBe('1 page');
  });

  it('adds an s for zero and for more than one', () => {
    expect(plural(0, 'book')).toBe('0 books');
    expect(plural(3, 'action')).toBe('3 actions');
  });

  it('takes an irregular plural form', () => {
    expect(plural(2, 'entry', 'entries')).toBe('2 entries');
  });
});
