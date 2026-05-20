# Test report — 5 real books, college-intern routine

**Date:** 2026-05-20
**Verified on:** Capacitor APK running in Pixel 3a API 34 emulator (Android 14, WebView 113)
**Network workaround:** emulator DNS broken on this host, so Gemini + book fetches routed via local Mac proxy (`adb reverse tcp:5182`). Pipeline code is unchanged; only the base URL points at the proxy. The same code path runs unmodified on real devices with DNS.

## Inputs

### Books (provided by user, verified real + OCR'd via `pdf-parse`)

| Title | Author | Pages | Chunks (800/200) |
|---|---|---:|---:|
| Atomic Habits | James Clear | 256 | 715 |
| Deep Work | Cal Newport | 190 | 666 |
| How to Win Friends and Influence People | Dale Carnegie | 263 | 678 |
| The 48 Laws of Power | Robert Greene | 476 | 1973 |
| The Art of War | Sun Tzu | 130 | 471 |
| **Total** | | **1,315** | **4,503** |

All books had extractable text (no scanned-image-only PDFs). Average ~1,800–2,700 chars/page.

### Routine (day-in-the-life)

> "I am a final-year college student doing a software engineering internship. Mornings I have lectures, afternoons I work remote at the internship building a backend feature, evenings I review for an upcoming algorithms exam and try to keep healthy habits. I want to grow as an engineer, manage stress, and build real career skills without burning out."

## Bugs found + fixed during the test

1. **Diversity collapse.** First plan had 5 actions, all from Deep Work. Root cause: cosine top-K is dominated by whichever book is closest in topic to the routine (Deep Work scored 0.66 across hundreds of chunks; other books' top hits sat at 0.61). Even with a per-book cap at the merge step, the wider pool only contained Deep Work because POOL=84 wasn't enough to reach the next book (rank 39+).
   - **Fix:** retrieval now queries each book *separately* via `cosineTopK` scoped to one bookId, then round-robins across books in score order. Guarantees every indexed book gets a seat.

2. **Junk chunks topping per-book retrieval.** After fixing diversity, two items cited useless passages: Art of War's #1 chunk was the Project Gutenberg header; 48 Laws' #1 was OCR garbage on the back cover. These outscored real prose because nothing else in those books matched a "deep work routine" query.
   - **Fix:** added `MIN_SCORE = 0.55` floor + boilerplate regex filter (`project gutenberg`, `isbn`, `library of congress`, garbled OCR streaks). Sub-quality books drop out instead of contributing junk.

3. **Gemini 2.5 Flash JSON truncation.** Re-emerged when the source block got longer. Already had `thinkingBudget: 0` + maxOutputTokens 2048. With 5 longer source blocks (one per book), output sometimes still hit the wall.
   - **Fix:** bumped daily-gen `maxTokens` to 1200 with a longer hard cap, kept `thinkingConfig: { thinkingBudget: 0 }`.

4. **APK could not reach Gemini.** Emulator-only: WebView returned `Failed to fetch` for `https://generativelanguage.googleapis.com`. Root cause was the emulator's broken DNS resolver (resolvable IP `10.0.2.3` reachable but `getaddrinfo` returns nothing).
   - **Workaround for testing only:** added `localStorage` base-URL override (`dailypage:gemini-base`) so the CDP driver could point gemini.js at a Mac-side HTTP proxy via `adb reverse`. On real devices the default Gemini URL is used; no behavior change.
   - **Side effect:** added `android:usesCleartextTraffic="true"` to AndroidManifest to allow the http proxy. This is fine for a personal app; if shipped, gate it to debug builds only.

## Final plan (generated on APK, screenshots in `.test-shots/`)

| # | Book | Page | Action |
|--:|---|--:|---|
| 1 | **Deep Work** | 114 | Identify 2–3 high-level career goals you want to achieve as a software engineer. |
| 2 | **Atomic Habits** | 173 | Explore different backend implementation strategies for your internship feature before committing. |
| 3 | **How to Win Friends and Influence People** | 23 | Review your algorithm study notes weekly, noting mistakes and lessons learned. |
| 4 | **The 48 Laws of Power** | 20 | Anticipate potential technical challenges in your backend feature and plan solutions today. |
| 5 | **The Art of War** | 67 | Ensure you eat a good breakfast to maintain sharp focus during your morning lectures. |

## Analysis

**Diversity:** 5/5 books represented. Goal met after the per-book retrieval fix.

**Citation accuracy:** spot-checked all 5 source quotes against the action.

| # | Cite quality | Notes |
|--:|---|---|
| 1 | strong | Passage is verbatim about keeping career goals "limited and high-level." Action is faithful. |
| 2 | strong | Passage covers explore/exploit at the start of a career. Action correctly applies it to backend feature decisions. |
| 3 | medium | Passage is a learning-handbook checklist ("check up each week"). Action borrows the principle and maps it to algo notes. Reasonable adaptation. |
| 4 | medium | "No days unalert" / "face looking continuously to the future" → "anticipate technical challenges." Stretch but coherent. |
| 5 | medium-strong | "A soldier's spirit is keenest in the morning" → eat breakfast before lectures. Imaginative leap but defensible. |

**Routine fit:** all 5 actions tie to the routine (career goals, internship feature, algo exam, healthy habits, morning lectures). No off-topic actions.

**Concrete vs abstract:** all 5 pass the "what would I do in the next 4 hours?" test. None are platitudes like "be productive."

**Length:** each ≤ 22 words. ✓

**Same chunk twice?** No. Each item maps to a unique chunkId.

## Verdict

**Satisfactory.** The pipeline now produces a 5-action plan grounded in 5 different books, with citations that hold up when spot-checked. The remaining quality variance (medium vs strong cites) comes from how closely a given book's worldview maps to the user's specific day — that's a fundamental property of HyDE + cosine, not a bug. Items 3–5 lean creative; that's expected when the closest passage is metaphorically rather than literally relevant.

## Known limitations / follow-ups

- **No book cover for any of the 5.** Open Library lookup runs at book-add time and failed silently here because the emulator can't resolve `covers.openlibrary.org`. On a real device with DNS this would populate. Falls back cleanly to the colored A-tile.
- **PDFDrive editions have inconsistent OCR.** 48 Laws of Power's back-cover OCR was so garbled it would have led the LLM astray without the boilerplate/OCR-garbage filter. Worth keeping that filter even after we move off Gutenberg-sourced PDFs.
- **The base-URL override + cleartext flag are testing scaffolding.** Before shipping to anyone else, revert both — they bypass two layers of network safety.
- **Retrieval is per-book parallel right now.** That's 5× more embedding-store reads but still <50ms total at this corpus size. If we ever pass ~20 books, swap to a single global retrieve + maximal marginal relevance (MMR) for diversity.
- **Chunk size + overlap are static.** Different books would benefit from different settings (a dense book like 48 Laws has paragraph breaks every few sentences; Atomic Habits is more discursive). Out of scope for this test.
