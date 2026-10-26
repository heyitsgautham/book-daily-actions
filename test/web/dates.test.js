import { describe, expect, it } from 'vitest';
import { dayOfYear, formatDay, localDay } from '../../public/dates.js';
import { withTimezone } from '../helpers/timezone.js';

describe('web client dates', () => {
  it('localDay matches the server format in local time', () => {
    const instant = new Date('2026-03-10T20:00:00Z');
    expect(withTimezone('Asia/Kolkata', () => localDay(instant))).toBe('2026-03-11');
    expect(withTimezone('America/New_York', () => localDay(instant))).toBe('2026-03-10');
  });

  it('formatDay prints a stored day as that day west of Greenwich', () => {
    expect(withTimezone('America/New_York', () => formatDay('2026-03-09'))).toBe('March 9');
    expect(withTimezone('Pacific/Pago_Pago', () => formatDay('2026-01-01'))).toBe('January 1');
  });

  it('formatDay still reads full timestamps in local time', () => {
    expect(withTimezone('Asia/Kolkata', () => formatDay('2026-03-10T20:00:00.000Z'))).toBe(
      'March 11',
    );
  });

  it('dayOfYear rolls over at local midnight after a DST change', () => {
    withTimezone('America/New_York', () => {
      expect(dayOfYear(new Date(2026, 2, 9, 0, 30))).toBe(68);
    });
  });
});
