# DailyPage — open tasks

Tracks work past the 5-book RAG test report. Tick off as we land.

## Now

- [ ] **Seed pipeline (host) + JSON loader (mobile).** Node script: `(PDF, title, author) → seeds/<slug>.json` with `{ title, author, pages, chunks: [{ id, page, text }], embeddings: Float32 (base64), dim, model, builtAt }`. Mobile: `addSeedBook(seedJson)` writes to IndexedDB, no Gemini call. Designed to extend to 25+ books. Out: 5 seeds for Atomic Habits, Deep Work, How to Win Friends, 48 Laws, Art of War.
- [ ] **Onboarding flow + book picker.** First-launch sequence: welcome → name (optional) → Gemini key (BYOK) → pick books (checklist of seed titles with covers, "Select all" / "Add my own" / "Skip"). Persist `dailypage:onboarded:v1`. Show on first launch only. Skip if `hasApiKey()` AND `hasIndexedBooks()`.
- [ ] **UI/UX colour palette refresh.** Audit current `styles.css`; propose primary, secondary, surface, surface-elev, ink/text, muted, success, warn, err, focus ring. CSS vars. Light + dark (AA contrast on body text). Apply across screens.
- [ ] **Sound effect update.** Review `docs/SOUND_DESIGN.md` + `services/sfx.js`. Add/replace SFX for: onboarding step advance, book selected, seed import success, mark done, skip, postpone, regen. Synthesised via WebAudio (no asset files). Toggle in Profile.

## Later

- [ ] **Scale seeds to 25+ books.** Each seed ~2.5MB → 25 × 2.5MB = ~60MB. Two options:
  - Bundle in APK (bigger download, instant first-run).
  - Lazy-fetch from CDN on book-pick (smaller APK, first import needs internet).
  Pick when we get there.
- [ ] **Backend feature filter for actions.** RAG occasionally suggests metaphor-heavy actions ("eat breakfast for keen focus" from Art of War). Optional: post-filter step that ranks generated actions by concreteness, regenerates the bottom 1–2.
- [ ] **Per-book chunk-size tuning.** 800/200 is one-size-fits-all. 48 Laws is dense (paragraph breaks every few sentences); Atomic Habits is discursive. Defer until corpus grows.

## Decisions logged

- 2026-05-20 — Network: real-device-only path (option A). Reverted `usesCleartextTraffic` + `allowMixedContent` scaffolding. Capacitor HTTP plugin not adopted; cost of losing DevTools network panel > value of broken-DNS emulator workaround.
- 2026-05-20 — Covers: bundled JPGs in `public-mobile/assets/covers/` for the 5 seed titles. Open Library remains the fallback for user-added books. Backfill on store load swaps any matching title's `coverUrl` to the bundled path.
