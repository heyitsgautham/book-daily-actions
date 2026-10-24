// Recursive character splitter — paragraph → line → sentence → word fallback.
// Mirrors LangChain's RecursiveCharacterTextSplitter defaults. 800 chars, 200 overlap.

const SEPARATORS = ['\n\n', '\n', '. ', ' ', ''];

function splitOn(text, sep) {
  if (sep === '') return Array.from(text);
  return text.split(sep).map((s, i, a) => (i < a.length - 1 ? s + sep : s));
}

function recursiveSplit(text, size, separators) {
  if (text.length <= size) return [text];
  const [sep, ...rest] = separators;
  const parts = splitOn(text, sep);
  const out = [];
  let buf = '';
  for (const p of parts) {
    if ((buf + p).length <= size) {
      buf += p;
    } else {
      if (buf) out.push(buf);
      if (p.length > size && rest.length) {
        out.push(...recursiveSplit(p, size, rest));
        buf = '';
      } else {
        buf = p;
      }
    }
  }
  if (buf) out.push(buf);
  return out;
}

function withOverlap(chunks, overlap) {
  if (overlap <= 0 || chunks.length <= 1) return chunks;
  const out = [chunks[0]];
  for (let i = 1; i < chunks.length; i++) {
    const prev = chunks[i - 1];
    const tail = prev.slice(Math.max(0, prev.length - overlap));
    out.push(tail + chunks[i]);
  }
  return out;
}

// Public: turn per-page PDF text into chunks tagged with page numbers.
// Strategy: chunk each page independently so page numbers stay accurate.
// Pages shorter than size become a single chunk; pages longer are split.
export function chunkPages(pages, opts = {}) {
  const size = opts.size || 800;
  const overlap = opts.overlap || 200;
  const out = [];
  let idx = 0;
  for (const { page, text } of pages) {
    const clean = (text || '')
      .replace(/\s+\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .trim();
    if (!clean) continue;
    const raw = recursiveSplit(clean, size, SEPARATORS);
    const withOv = withOverlap(raw, overlap);
    for (const t of withOv) {
      const trimmed = t.trim();
      if (trimmed.length < 60) continue; // drop short orphan lines (page numbers, headers)
      out.push({ idx: idx++, page, text: trimmed });
    }
  }
  return out;
}
