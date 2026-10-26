import { describe, expect, it, vi } from 'vitest';
import { withTimezone } from '../helpers/timezone.js';
import {
  coverIndex,
  dayOfYear,
  escapeHtml,
  localDay,
  setHaptics,
  tapHaptic,
  truncate,
} from '../../public-mobile/src/services/util.js';

describe('escapeHtml', () => {
  it('escapes every HTML-significant character', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;',
    );
  });

  it('stringifies non-strings', () => {
    expect(escapeHtml(42)).toBe('42');
  });
});

describe('coverIndex', () => {
  it('is stable for the same id and stays within the six cover styles', () => {
    expect(coverIndex('book-1')).toBe(coverIndex('book-1'));
    for (const id of ['a', 'b', 'c', 'some-long-uuid-value', '']) {
      expect(coverIndex(id)).toBeGreaterThanOrEqual(0);
      expect(coverIndex(id)).toBeLessThan(6);
    }
  });
});

describe('truncate', () => {
  it('leaves short strings alone', () => {
    expect(truncate('short', 10)).toBe('short');
  });

  it('cuts to n characters including the ellipsis and trims the cut', () => {
    expect(truncate('one two three', 9)).toBe('one two…');
    expect(truncate('one two three', 9)).toHaveLength(8);
  });
});

describe('tapHaptic', () => {
  it('calls the installed implementation with the style', () => {
    const impl = vi.fn();
    setHaptics(impl);
    tapHaptic('heavy');
    expect(impl).toHaveBeenCalledWith('heavy');
  });

  it('swallows errors from the native bridge', () => {
    setHaptics(() => {
      throw new Error('no haptics on this device');
    });
    expect(() => tapHaptic()).not.toThrow();
    setHaptics(null);
  });
});

describe('localDay', () => {
  it('formats the local calendar date with zero padding', () => {
    expect(localDay(new Date(2026, 1, 3, 23, 59))).toBe('2026-02-03');
  });
});

describe('dayOfYear', () => {
  it('is 1 on January 1st and counts the leap day', () => {
    expect(dayOfYear(new Date(2026, 0, 1, 9))).toBe(1);
    expect(dayOfYear(new Date(2028, 2, 1, 9))).toBe(61);
  });

  it('rolls over at local midnight after clocks go forward', () => {
    withTimezone('America/New_York', () => {
      expect(dayOfYear(new Date(2026, 2, 9, 0, 30))).toBe(68);
    });
  });
});
