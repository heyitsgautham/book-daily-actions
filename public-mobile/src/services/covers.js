// Open Library cover lookup. No API key needed.
// Returns a URL string or '' if no cover available.

const CACHE = 'dailypage:covers:v1';
function loadCache() { try { return JSON.parse(localStorage.getItem(CACHE)) || {}; } catch { return {}; } }
function saveCache(c) { localStorage.setItem(CACHE, JSON.stringify(c)); }

// Use search.json to resolve a cover_i, then build covers URL with default=false
// so a 404 returns 404 instead of a placeholder image.
export async function fetchCoverUrl(title, author) {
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
    const url = cover
      ? `https://covers.openlibrary.org/b/id/${cover}-L.jpg?default=false`
      : '';
    cache[k] = url;
    saveCache(cache);
    return url;
  } catch {
    cache[k] = '';
    saveCache(cache);
    return '';
  }
}
