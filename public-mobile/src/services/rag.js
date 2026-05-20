// RAG pipeline: HyDE expansion → embed → retrieve → generate 5 actions JSON.
// Prompts pinned in docs/ARCHITECTURE.md.

import { embedOne, generateText, generateJson } from './gemini.js';
import { cosineTopK } from './vectorStore.js';

const HYDE_TMPL = (question) => (
`Please write a passage to answer the question
Try to include as many key details as possible.


${question}


Passage:"""
`);

const SYSTEM_RULES = (
`You curate 5 specific actions the user can do TODAY, drawn from passages of books they have read.
Rules:
- Output EXACTLY 5 items.
- Each item must be a single sentence, imperative, second-person ("you"), <= 22 words.
- Each item MUST cite a passage from the provided Sources by its source_id.
- Pick passages spanning at least 2 different books when possible.
- Prefer concrete behaviors over abstractions ("text one old friend" not "be social").
- Match the spirit of the user's today routine.`
);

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
  const transcript = (routineTranscript || '').trim()
    || 'Mix it up — surprise me with a varied set of practical actions.';
  const passage = await hydePassage(transcript);
  const queryVec = await embedOne(passage, 'RETRIEVAL_QUERY');
  const allTop = await cosineTopK(queryVec, k + excludeChunkIds.size, scopeBookIds);
  const filtered = allTop.filter(c => !excludeChunkIds.has(c.id)).slice(0, k);

  if (filtered.length === 0) {
    throw new Error('No book chunks available. Add a book first.');
  }

  const sources = filtered.map((c, i) => ({
    sid: i + 1,
    chunk: c,
  }));

  const sourceBlock = sources.map(s =>
    `[${s.sid}] (p.${s.chunk.page}) "${s.chunk.text.replace(/"/g, "'").slice(0, 480)}"`
  ).join('\n');

  const userPrompt = (
`${SYSTEM_RULES}

Today's routine: ${transcript}

Sources:
${sourceBlock}

Return JSON: { items: [{ action, source_id }] }. Exactly ${count} items.`
  );

  const raw = await generateJson(userPrompt, SCHEMA, { temperature: 0.7, maxTokens: 800 });
  const items = (raw.items || []).slice(0, count).map((it, i) => {
    const src = sources.find(s => s.sid === Number(it.source_id)) || sources[i % sources.length];
    return {
      action: String(it.action || '').trim(),
      chunkId: src.chunk.id,
      bookId: src.chunk.bookId,
      page: src.chunk.page,
      sourceQuote: src.chunk.text.slice(0, 300),
    };
  });
  return { transcript, items };
}
