# DailyPage — open tasks

Tracks work past the 5-book RAG test report. Tick off as we land.

## Now

- [x] **Seed pipeline (host) + JSON loader (mobile).** `scripts/build-seeds.mjs` (Node) reads PDFs listed in `scripts/seeds.config.json`, chunks with the shared `chunker.js`, calls Gemini batchEmbed, writes `public-mobile/assets/seeds/<slug>.json` + `manifest.json`. Mobile `addSeedBook(slug)` in `state/store.js` writes the seed to IndexedDB with zero Gemini calls. 5 seeds shipped (Atomic Habits, Deep Work, How to Win Friends, 48 Laws, Art of War) totalling ~22MB. Design: `docs/research/SEED_PIPELINE.md`.
- [x] **Onboarding flow + book picker.** First-launch overlay (`screens/onboarding.js`) above #screen-host: welcome → BYOK Gemini key → seed-book checklist (covers + chunk counts) → done. "Skip", "Add my own PDF", "Select all" escape hatches. Persists `dailypage:onboarded:v1`. Mounted by `app.js` when flag absent. Design: `docs/research/ONBOARDING.md`.
- [x] **UI/UX colour palette refresh.** Two-layer token system (primitive `--c-*` → semantic `--surface/--ink/--primary/...`) + legacy aliases so no component file needs touching. Light + dark themes (AA verified on body text — see PALETTE.md table). Manual `data-theme="light|dark"` override with system fallback via `prefers-color-scheme`. New `services/theme.js`. Profile gains a System/Light/Dark segmented toggle. `*:focus-visible` ring added. Design: `docs/research/PALETTE.md`.
- [x] **Sound effect update.** Three new WebAudio recipes (`skip`, `postpone`, `regen`) added to `services/sfx.js`. Plan-item action buttons in `today.js` swapped from overloaded `tap/tab/page` to the new semantic SFX. Onboarding step advance / book select / install success reuse existing `tab/tap/success`. All under the existing Profile sound toggle. Design: `docs/research/SFX.md`. Table in `docs/SOUND_DESIGN.md` updated.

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
