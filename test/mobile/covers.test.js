import { describe, expect, it } from 'vitest';
import {
  bundledCover,
  normTitle,
  resolveStoredCover,
} from '../../public-mobile/src/services/covers.js';

describe('normTitle', () => {
  it('lowercases, strips punctuation and collapses spaces', () => {
    expect(normTitle('  The Art  of War! ')).toBe('the art of war');
    expect(normTitle(undefined)).toBe('');
  });
});

describe('bundledCover', () => {
  it('matches the bundled starter book with or without a leading "The"', () => {
    expect(bundledCover('The Art of War')).toBe('assets/covers/art-of-war.svg');
    expect(bundledCover('art of war')).toBe('assets/covers/art-of-war.svg');
  });

  it('returns undefined for any other title', () => {
    expect(bundledCover('Walden')).toBeUndefined();
  });
});

describe('resolveStoredCover', () => {
  it('moves a bundled title to the shipped asset', () => {
    expect(resolveStoredCover('The Art of War', 'assets/covers/art-of-war.jpg')).toBe(
      'assets/covers/art-of-war.svg',
    );
  });

  it('clears a path to a bundled cover that no longer ships', () => {
    expect(resolveStoredCover('Some Removed Seed', 'assets/covers/removed.jpg')).toBe('');
  });

  it('leaves remote and missing covers alone', () => {
    const remote = 'https://covers.openlibrary.org/b/id/42-L.jpg?default=false';
    expect(resolveStoredCover('Walden', remote)).toBe(remote);
    expect(resolveStoredCover('Walden', '')).toBe('');
    expect(resolveStoredCover('Walden', undefined)).toBeUndefined();
  });
});
