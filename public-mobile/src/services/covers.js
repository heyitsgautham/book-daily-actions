// Cover lookup. Prefers bundled assets for seed titles; falls back to Open Library.
// Returns a URL string or '' if no cover available.

// Map of normalised "title" → bundled asset. Author is ignored on purpose so
// alternate authors/translators (e.g. Art of War: Sun Tzu / Lionel Giles) still match.
const BUNDLED = {
  'the art of war': 'assets/covers/art-of-war.svg',
  'art of war': 'assets/covers/art-of-war.svg',
};
const BUNDLED_PREFIX = 'assets/covers/';

export function normTitle(t) {
  return String(t || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function bundledCover(title) {
  return BUNDLED[normTitle(title)];
}

// The cover a stored book should show. A bundled title always gets its local
// asset. A book still pointing at a bundled file that no longer ships gets ''
// so the card falls back to its letter tile. Anything else is left alone.
export function resolveStoredCover(title, coverUrl) {
  const bundled = bundledCover(title);
  if (bundled) return bundled;
  if (typeof coverUrl === 'string' && coverUrl.startsWith(BUNDLED_PREFIX)) return '';
  return coverUrl;
}

const CACHE = 'dailypage:covers:v1';
function loadCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE)) || {};
  } catch {
    return {};
  }
}
function saveCache(c) {
  localStorage.setItem(CACHE, JSON.stringify(c));
}

// Use search.json to resolve a cover_i, then build covers URL with default=false
// so a 404 returns 404 instead of a placeholder image.
export async function fetchCoverUrl(title, author) {
  const bundled = bundledCover(title);
  if (bundled) return bundled;

  const cache = loadCache();
  const k = `${(title || '').toLowerCase()}|${(author || '').toLowerCase()}`;
  if (cache[k] !== undefined) return cache[k]; // empty string also cached as 'no cover'

  try {
    const q = new URLSearchParams({
      title: title || '',
      ...(author ? { author } : {}),
      limit: '1',
      fields: 'cover_i,title,author_name',
    });
    const res = await fetch(`https://openlibrary.org/search.json?${q}`);
    if (!res.ok) throw new Error('search failed');
    const json = await res.json();
    const cover = json.docs?.[0]?.cover_i;
    const url = cover ? `https://covers.openlibrary.org/b/id/${cover}-L.jpg?default=false` : '';
    cache[k] = url;
    saveCache(cache);
    return url;
  } catch {
    // Offline or Open Library down: show no cover now, but leave the cache
    // alone so the next lookup tries again instead of remembering "no cover".
    return '';
  }
}
