import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bundledCover,
  fetchCoverUrl,
  normTitle,
  resolveStoredCover,
} from '../../public-mobile/src/services/covers.js';
import { memoryStorage } from './memoryStorage.js';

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

describe('fetchCoverUrl', () => {
  const found = { ok: true, json: async () => ({ docs: [{ cover_i: 42 }] }) };
  const none = { ok: true, json: async () => ({ docs: [] }) };

  beforeEach(() => {
    globalThis.localStorage = memoryStorage();
    globalThis.fetch = vi.fn();
  });
  afterEach(() => {
    delete globalThis.localStorage;
    delete globalThis.fetch;
  });

  it('uses the bundled cover without a network call', async () => {
    expect(await fetchCoverUrl('The Art of War', 'Sun Tzu')).toBe('assets/covers/art-of-war.svg');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks Open Library once and caches the answer', async () => {
    fetch.mockResolvedValue(found);
    const url = 'https://covers.openlibrary.org/b/id/42-L.jpg?default=false';
    expect(await fetchCoverUrl('Field Notes', 'A. Writer')).toBe(url);
    expect(await fetchCoverUrl('Field Notes', 'A. Writer')).toBe(url);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toContain('title=Field+Notes');
    expect(fetch.mock.calls[0][0]).toContain('author=A.+Writer');
  });

  it('caches a book Open Library has no cover for', async () => {
    fetch.mockResolvedValue(none);
    expect(await fetchCoverUrl('Obscure Zine', '')).toBe('');
    expect(await fetchCoverUrl('Obscure Zine', '')).toBe('');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failed lookup instead of caching "no cover"', async () => {
    fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await fetchCoverUrl('Field Notes', '')).toBe('');
    fetch.mockResolvedValueOnce({ ok: false, status: 503 });
    expect(await fetchCoverUrl('Field Notes', '')).toBe('');
    fetch.mockResolvedValueOnce(found);
    expect(await fetchCoverUrl('Field Notes', '')).toContain('/b/id/42-L.jpg');
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
