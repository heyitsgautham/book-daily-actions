# DailyPage — RAG architecture

Last redesign target: replace single-quote Today view with **5 daily actions** retrieved
from the user's actual book corpus, conditioned on today's voice routine.

This doc is the source of truth for the RAG pipeline. It survives context
compaction — read it first if you're coming back cold.

---

## Goal

Each morning the user gets **5 concrete things to try today**, each one grounded
in a passage from a book they've added to the library. The actions are personalised
by what the user said about their day (voice intake).

We dropped:
- Heuristic action extraction (regex over PDF text).
- 5 hand-curated starter books.
- Single-quote Today UI.

We added:
- HyDE-style RAG over the user's own books.
- 5-card Today UI with per-card actions (done / skip / regen-one / postpone).
- BYOK Gemini API key.

---

## Stack

| Concern | Choice |
|---|---|
| Embedding model | `gemini-embedding-001` via Gemini REST, `outputDimensionality: 768`, `taskType: RETRIEVAL_DOCUMENT` for chunks, `RETRIEVAL_QUERY` for HyDE passage. |
| Generation model | `gemini-2.5-flash` with `responseMimeType: application/json` + `responseSchema` for the 5-action output, plain text for HyDE expansion. |
| Vector store | IndexedDB (`dailypage` DB, `chunks` object store, indexed by `bookId`). Cosine similarity computed in JS — corpus is small (10s of books, ~1k chunks each). |
| Chunking | Recursive character splitter (separator hierarchy `["\n\n", "\n", ". ", " ", ""]`), `chunkSize: 800`, `chunkOverlap: 200`. Same defaults the LangChain / LlamaIndex community converged on. |
| API auth | BYOK — user pastes Gemini key in Profile → Settings. Stored localStorage under `dailypage:gemini:v1`. All Gemini calls go direct from the client. |
| Covers | Open Library `covers.openlibrary.org/b/title/<urlencoded>-L.jpg` on book add. Falls back to colored A-tile if 404. |

---

## Pipeline

### A. On book add (one-time per book)

```
PDF file
  → readPdfPages()         per-page text + page number
  → chunkBook()            paragraph-aware recursive splitter, 800/200
  → batchEmbed(chunks)     Gemini batchEmbedContents, RETRIEVAL_DOCUMENT
  → IndexedDB.put(chunks)  { bookId, idx, text, page, embedding: Float32Array }
```

### B. Morning open (per day)

```
1. App boots. If !routine for today → show VoiceSheet.
2. User speaks: "Today I have gym, two meetings, deep work block at 3pm."
   → store routine { date, transcript }.
3. Generate daily plan:
     hydePassage = LLM("Please write a passage to answer the question…",
                       question = routine.transcript)
     queryVec    = embed(hydePassage, RETRIEVAL_QUERY)
     candidates  = IndexedDB.allChunks(scope = user's books)
     topK        = cosineTopK(queryVec, candidates, k = 12)
     actionsJson = LLM(systemPrompt, topK, routine, schema = ActionList5)
4. Persist daily plan keyed by ISO date in localStorage:
     dailypage:plan:v2 = { date, items: [{ id, text, bookId, page, sourceQuote, status }] }
5. Render 5 cards.
```

`Surprise Me` button skips step 1, uses a generic routine `"Mix it up — surprise
me with a varied set of practical actions."` and re-runs generation.

### C. Per-card buttons

| Button | Behavior |
|---|---|
| ✓ done | mark item `status: 'done'`; persists. Counts toward stats. |
| ✗ skip | mark `status: 'skipped'`. No regen. |
| ↻ regen | re-runs daily-gen but excludes this item's chunk + sibling items' chunks. Updates only this card. |
| → postpone | mark `status: 'postponed'`. On tomorrow's open, this item is **kept** (carryover) and only 4 new ones are generated. Hard cap: an item can postpone at most 2 days. |

---

## Prompts

### HyDE expansion (text-out)

Adapted from LlamaIndex `DEFAULT_HYDE_PROMPT` (verbatim from `llama-index-core/llama_index/core/prompts/default_prompts.py`):

```
Please write a passage to answer the question
Try to include as many key details as possible.


{question}


Passage:"""
```

Where `{question}` is the user's routine transcript prefixed with
`"What are practical, actionable things I should focus on today, given that "`.

### Daily 5-action generation (JSON-out)

System:

```
You curate 5 specific actions the user can do TODAY, drawn from passages of books
they have read. Rules:
- Output EXACTLY 5 items.
- Each item must be a single sentence, imperative, second-person ("you"), <= 22 words.
- Each item MUST cite a passage from the provided sources by its source_id.
- Pick passages spanning at least 2 different books when possible.
- Prefer concrete behaviors over abstractions ("text one old friend" not "be social").
- Match the spirit of the user's today routine.
```

User:

```
Today's routine: {routine.transcript}

Sources:
[1] {book.title} (p.{chunk.page}) — "{chunk.text}"
[2] ...
[12] ...

Return JSON: { items: [{ action, source_id }] }
```

`responseSchema` enforces shape. We then join `source_id` back to chunk to attach
`bookId`, `page`, `sourceQuote`.

---

## IndexedDB schema

```
DB: dailypage  (version 1)
ObjectStore: chunks  (keyPath: id, autoIncrement)
  Indices:
    bookId    — for delete-cascade on book removal
    by_book_idx (bookId, idx) — for ordered iteration if needed
  Record shape:
    {
      id:        auto,
      bookId:    string,           // matches books[].id in localStorage
      idx:       number,           // chunk position in book
      page:      number,           // PDF page number (1-based)
      text:      string,           // chunk text
      embedding: Float32Array(768) // gemini-embedding-001 truncated
    }
```

We pay one IndexedDB.getAll() per query then cosine in JS. At <10k chunks this is
sub-50ms on a phone. If we ever exceed, switch to ANN (HNSW via `hnswlib-wasm`).

---

## Migration

On first launch after this redesign:
- If `dailypage:books:v1` has any books → re-chunk + embed each on the next add
  flow. Existing books surfaced in a banner: "Reindex {N} books to use the new
  engine — needs Gemini key." Tap → reindex sweep.
- `dailypage:today:v1` (single-action format) is migrated to a one-shot empty
  plan; user sees the empty-state.
- Seed flag `dailypage:seeded:v1` is left alone; we just stop creating seeds.

---

## Files

```
public-mobile/src/services/
  pdf.js          (modified) — exports readPdfPages(): { pages: [{ page, text }] }
  chunker.js      (new)      — recursiveSplit(text, { size, overlap })
  gemini.js       (new)      — embed(), embedBatch(), generate(), generateJson()
  vectorStore.js  (new)      — open(), putChunks(), deleteByBook(), cosineTopK()
  rag.js          (new)      — hydePassage(), buildDailyPlan()
  covers.js       (new)      — fetchCoverUrl(title)

public-mobile/src/state/store.js
  rewritten — drops seedIfNeeded(), heuristic actions, single-action getToday()
  adds      — getPlan(today), setPlanItemStatus(id, status), regenItem(id),
              postponeItem(id), reindexBook(bookId), getApiKey, setApiKey

public-mobile/src/screens/today.js
  rewritten — header, 5 cards, voice/SurpriseMe buttons, empty + needs-key states

public-mobile/src/screens/add.js
  modified  — progress bar (chunking → embedding → done)

public-mobile/src/screens/profile.js
  modified  — Gemini key input, Reindex all, About

public-mobile/src/components/voiceSheet.js (new)
  bottom-sheet modal for routine intake on open
```

Files removed: `services/seed.js`, `services/extract.js`, `services/voice.js`
(superseded by voiceSheet.js).

---

## Rate limits / cost notes

Gemini free tier (May 2026):
- Flash: 1,500 RPD, 15 RPM
- Embedding: 1,500 RPD, 100 RPM, batch ≤100 contents per call

Worst case a 300-page book makes ~600 chunks → 6 batch calls. Daily generation
is 1 HyDE call + 1 batchEmbed(1) + 1 generation = 3 calls/day per user. Plenty
of headroom on free tier.
