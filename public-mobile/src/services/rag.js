// RAG pipeline: HyDE expansion → embed → retrieve → generate 5 actions JSON.
// Prompts pinned in docs/ARCHITECTURE.md.

import { embedOne, generateText, generateJson } from './gemini.js';
import { cosineTopK } from './vectorStore.js';

const HYDE_TMPL = (question) =>
  `Please write a passage to answer the question
Try to include as many key details as possible.


${question}


Passage:"""
`;

const systemRules = (n) =>
  `You turn book passages into ${n} specific actions the user can do TODAY.
Rules:
- Output EXACTLY ${n} items in the same order as the Required source_ids.
- For each Required source_id, write ONE action sentence inspired by that passage.
- Each action: single sentence, imperative, second-person ("you"), <= 22 words.
- Concrete behaviors over abstractions ("text one old friend" not "be social").
- Tie each action loosely to the user's today routine, but stay faithful to the passage.`;

const SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          action: { type: 'string' },
          source_id: { type: 'integer' },
        },
        required: ['action', 'source_id'],
      },
    },
  },
  required: ['items'],
};

export async function hydePassage(routineTranscript) {
  const q = `What are practical, actionable things I should focus on today, given that ${routineTranscript}`;
  return generateText(HYDE_TMPL(q), { temperature: 0.5, maxTokens: 400 });
}

// Build the daily plan. `excludeChunkIds` lets us regen a single card.
// `forceDiverseBooks` true biases retrieval to spread across books.
export async function buildDailyPlan({
  routineTranscript,
  scopeBookIds = null,
  excludeChunkIds = new Set(),
  k = 14,
  count = 5,
} = {}) {
  const transcript =
    (routineTranscript || '').trim() ||
    'Mix it up — surprise me with a varied set of practical actions.';
  const passage = await hydePassage(transcript);
  const queryVec = await embedOne(passage, 'RETRIEVAL_QUERY');

  // Per-book top-K — single book often dominates global retrieval (Deep Work
  // is a routine/focus book whose every chunk outscores other books' top hits
  // on a "deep work" routine query). Query each book independently to
  // guarantee every book contributes its best passages.
  const MIN_SCORE = 0.55;
  const isBoilerplate = (t) => {
    const s = (t || '').toLowerCase();
    return (
      /project gutenberg|etext|public domain|table of contents|copyright \d{4}|all rights reserved|isbn|library of congress/i.test(
        s,
      ) || /[^a-z0-9\s.,;:'"\-?!()[\]]{4,}/i.test(s)
    ); // garbled OCR (4+ weird chars in a row)
  };
  const allBookIds =
    scopeBookIds && scopeBookIds.length
      ? scopeBookIds
      : Array.from(new Set((await cosineTopK(queryVec, Infinity)).map((c) => c.bookId)));
  const PER_BOOK = Math.max(6, Math.ceil(k / Math.max(1, allBookIds.length)) + 3);
  const perBookResults = await Promise.all(
    allBookIds.map((bid) => cosineTopK(queryVec, PER_BOOK + excludeChunkIds.size + 10, [bid])),
  );
  const buckets = new Map();
  for (let i = 0; i < allBookIds.length; i++) {
    const bid = allBookIds[i];
    const chunks = perBookResults[i]
      .filter((c) => !excludeChunkIds.has(c.id))
      .filter((c) => c.score >= MIN_SCORE)
      .filter((c) => !isBoilerplate(c.text))
      .slice(0, PER_BOOK);
    if (chunks.length) buckets.set(bid, chunks);
  }
  // Sort book order by their #1 candidate's score (best book first).
  const bookIds = [...buckets.keys()];
  bookIds.sort((a, b) => (buckets.get(b)[0]?.score || 0) - (buckets.get(a)[0]?.score || 0));
  // Round-robin: rank-0 from each book, then rank-1, etc., until we have k.
  const filtered = [];
  for (let rank = 0; filtered.length < k; rank++) {
    let advanced = false;
    for (const bid of bookIds) {
      const c = buckets.get(bid)[rank];
      if (!c) continue;
      filtered.push(c);
      advanced = true;
      if (filtered.length >= k) break;
    }
    if (!advanced) break;
  }

  if (filtered.length === 0) {
    throw new Error('No book chunks available. Add a book first.');
  }

  // Pre-pick the `count` chunks to use (one per book, round-robin across books),
  // so the LLM only writes the action text. This GUARANTEES book diversity.
  const picksByBook = new Map();
  const required = [];
  // Walk the round-robin filtered list in order — first chunk of each new book first.
  for (const c of filtered) {
    if (picksByBook.has(c.bookId)) continue;
    picksByBook.set(c.bookId, c);
    required.push(c);
    if (required.length >= count) break;
  }
  // If we have fewer books than `count`, allow second picks per book.
  if (required.length < count) {
    for (const c of filtered) {
      if (required.includes(c)) continue;
      required.push(c);
      if (required.length >= count) break;
    }
  }

  const sources = required.map((c, i) => ({ sid: i + 1, chunk: c }));

  const sourceBlock = sources
    .map((s) => `[${s.sid}] (p.${s.chunk.page}) "${s.chunk.text.replace(/"/g, "'").slice(0, 480)}"`)
    .join('\n');

  const requiredIds = sources.map((s) => s.sid).join(', ');
  const userPrompt = `${systemRules(count)}

Today's routine: ${transcript}

Sources:
${sourceBlock}

Required source_ids in order: ${requiredIds}

Return JSON: { items: [{ action, source_id }] }. Exactly ${count} items, one per Required source_id, in that order.`;

  const raw = await generateJson(userPrompt, SCHEMA, { temperature: 0.7, maxTokens: 1200 });
  return { transcript, items: alignToSources(raw, sources, count) };
}

// Pairs each pre-picked source with the action the model wrote for it,
// matching on source_id so a reordered or partial reply still lands each
// action on its own passage. Only a reply with no usable source_ids falls
// back to position. A source with no action is dropped instead of becoming
// an empty card.
export function alignToSources(raw, sources, count) {
  const llmItems = Array.isArray(raw?.items)
    ? raw.items.filter((it) => it && typeof it === 'object')
    : [];
  const bySourceId = new Map();
  for (const it of llmItems) {
    const sid = Number(it.source_id);
    if (Number.isInteger(sid) && !bySourceId.has(sid)) bySourceId.set(sid, it);
  }
  const matchById = sources.some((src) => bySourceId.has(src.sid));
  return sources
    .slice(0, count)
    .map((src, i) => {
      const it = (matchById ? bySourceId.get(src.sid) : llmItems[i]) || {};
      return {
        action: String(it.action || '').trim(),
        chunkId: src.chunk.id,
        bookId: src.chunk.bookId,
        page: src.chunk.page,
        sourceQuote: src.chunk.text.slice(0, 300),
      };
    })
    .filter((item) => item.action);
}
