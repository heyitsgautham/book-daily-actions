# Architecture

DailyPage has three clients that share one idea, a few small actions a day drawn from a book.
This file covers how the two Android apps build each day's plan.
The web server's heuristic extractor is in [EXTRACTION.md](EXTRACTION.md), and its routes and modules are in the README.

## Repository layout

| Path | What it holds |
|---|---|
| `server.js`, `src/`, `public/` | Express server and its web client, no Gemini |
| `public-mobile/` | Web code of the Capacitor app, plain ES modules, no build step |
| `capacitor-app/` | Capacitor shell for `public-mobile/`, with its own `package.json`, lockfile and Gradle project |
| `kotlin-app/` | Native rewrite in Kotlin, Jetpack Compose and Room |
| `scripts/build-seeds.mjs` | Builds the prebuilt starter book both Android apps ship |
| `test/` | Vitest suites for the server, the web client helpers and `public-mobile/src` |

## Models and storage

| Concern | Capacitor app | Kotlin app |
|---|---|---|
| Embeddings | `gemini-embedding-001`, 768 dimensions | same, so seed vectors and query vectors compare |
| Generation | `gemini-2.5-flash`, thinking budget 0, JSON schema for the plan | same |
| Passage store | IndexedDB `dailypage`, object store `chunks`, indexed by `bookId` | Room table `chunks`, embedding packed as little-endian float32 |
| Plan and routine | `localStorage`, keyed by the local calendar day | Room tables `plans`, `plan_items`, `routines`, `day_log` |
| Gemini key | pasted by the user, kept in `localStorage` | pasted by the user, kept in DataStore |

The embedding model and size must match `assets/seeds/manifest.json`.
`GeminiModelsTest` in the Kotlin app fails if they drift apart.

## Adding a book

```
PDF on the phone
  readPdfPages()       per-page text, using the vendored pdf.js
  chunkPages()         recursive splitter on "\n\n", "\n", ". ", " ", 800 characters with 200 overlap
  embedBatch()         batchEmbedContents, RETRIEVAL_DOCUMENT, up to 100 texts per call
  putChunks()          { bookId, idx, page, text, embedding } into IndexedDB
```

This is the Capacitor app's flow.
The Kotlin app has no PDF import yet and only installs the prebuilt starter book.

The book is saved and shown as soon as its chunks are stored.
Its cover comes from Open Library's search API afterwards.
A failed lookup is not cached, and the app asks again for every coverless book at the next launch.

The starter book, Sun Tzu's The Art of War in the public-domain Lionel Giles translation, ships with its chunks and vectors already built.
Installing it makes no Gemini call.

## Building the day's plan

```
1. The user dictates a short note about the day, or taps Surprise me for a generic one.
2. HyDE: Gemini writes a hypothetical passage that answers
   "What are practical, actionable things I should focus on today, given that <note>".
3. That passage is embedded with RETRIEVAL_QUERY.
4. Each book is searched on its own, so one book cannot crowd out the rest:
   keep chunks with cosine >= 0.55, drop boilerplate and garbled OCR,
   take the best max(6, ceil(14 / books) + 3) per book.
5. Books are interleaved round robin, best book first, up to 14 candidates.
6. One passage per book is picked first, then second picks fill up to the day's count.
7. Gemini writes one action per picked passage and returns { items: [{ action, source_id }] }.
8. Each action is matched to its passage by source_id. A passage with no action is dropped.
```

The day's count is 5 by default and 3 to 10 in Profile.
Swapping one card reruns steps 2 to 8 for a single passage, excluding every passage already in the plan.

## Days, carry-over and stats

Both apps start a new day at the phone's local midnight.

| Card button | Effect |
|---|---|
| Done | marks the item done, counts toward stats and the streak |
| Skip | marks it skipped |
| Swap | replaces it with an action from a passage not yet in the plan |
| Postpone | marks it postponed, and tomorrow's plan starts with it as a pending, carried item |

An action can be carried at most twice, then it drops out.
When the app starts, every past day's plan not yet logged is rolled up into a per-day log of done, skipped and postponed counts.
The Stats tab adds today's live counts to the logged days, counting each day once.
The streak counts consecutive days with at least one done action, starting from yesterday while today is still open.
The Capacitor app forgives one missed day in any seven, and the Kotlin app one missed day per streak.

## Prompts

The HyDE prompt is LlamaIndex's `DEFAULT_HYDE_PROMPT`.

```
Please write a passage to answer the question
Try to include as many key details as possible.


{question}


Passage:"""
```

The plan prompt starts with these rules, with `{n}` set to the day's count.

```
You turn book passages into {n} specific actions the user can do TODAY.
Rules:
- Output EXACTLY {n} items in the same order as the Required source_ids.
- For each Required source_id, write ONE action sentence inspired by that passage.
- Each action: single sentence, imperative, second-person ("you"), <= 22 words.
- Concrete behaviors over abstractions ("text one old friend" not "be social").
- Tie each action loosely to the user's today routine, but stay faithful to the passage.
```

It then lists the routine, the numbered sources as `[id] (p.page) "text"`, and the required source ids in order.
`rag.js` and `PlanGenerator.kt` hold the two copies, and their tests cover the retrieval and the alignment.

## Free tier budget

A day's plan costs three calls, one HyDE generation, one query embedding and one plan generation.
A 300-page book makes about 600 chunks, so adding it takes about six batch embedding calls.
Both fit the Gemini free tier with room to spare.
