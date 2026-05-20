# DailyPage — issues found in E2E pass (2026-05-21)

E2E driver: emulator-5554 (Pixel 3a API 34), `com.dailypage.app` v1.0, CDP at localhost:9222.
User stories: `docs/USER_STORIES.md`. Screens covered: today, library, bookDetail, add, stats, profile, onboarding.

Each issue links to the failing user story (or partial pass), severity, repro, root cause, and proposed fix. Fixes are applied in the same change set as this file (see commits).

---

## ISSUE-1 — regen failure leaves the card in `is-regen` state forever

**Severity:** High (functional, visible)
**Affected story:** US-23 (regen)
**Screen:** `today.js`

**Repro**
1. Have a plan with pending items.
2. Tap the **→ regen** button on any card with no network (or any failed Gemini call).
3. The card's spinner overlay (`pi-item.is-regen` styling: opacity .4 + `pointer-events:none`) stays on, blocking further interaction. Toast shows the raw error.

**Root cause** `today.js:185-193` — handler adds `li.classList.add('is-regen')` before `await`, but on failure there is no `.finally(() => li.classList.remove('is-regen'))`. On success, the subsequent `emit()` from `regenPlanItem` re-renders and clears the class indirectly; on failure there is no re-render.

**Fix** Wrap the regen handler in `try/finally` and remove the class in `finally`. Belt + suspenders: also remove it after the await completes on success.

---

## ISSUE-2 — `pi-done` background is hardcoded cream, breaking dark mode

**Severity:** Medium (visual regression introduced by the dark-mode landing)
**Affected story:** US-20 (mark done) — functional pass, visual fail
**Screen:** all themes; today plan cards

**Repro**
1. Switch theme to **Dark** via Profile.
2. Mark any plan card as ✓ done.
3. Card flips to a glaring cream (`#efeae0`) background while the rest of the screen is dark brown — high-contrast eyesore, also breaks the warm-paper-on-dark identity.

**Root cause** `styles.css:686` — `.plan-item.pi-done { background: #efeae0; }` predates the dark theme. Light only.

**Fix** Use `color-mix` or a semantic token: `color-mix(in srgb, var(--surface-elev) 88%, var(--success) 12%)`. Falls back to the cream tone in light mode and to a subtle moss-tinted dark surface in dark mode. No new variable required.

---

## ISSUE-3 — regen error toast surfaces raw "Failed to fetch"

**Severity:** Low (UX polish)
**Affected story:** US-23 / US-53
**Screen:** `today.js`

**Repro** Same as ISSUE-1 — observed toast text: `Failed to fetch`.

**Root cause** `today.js:189` passes `err.message` directly. When the offending error is a bare `TypeError: Failed to fetch` from a Gemini DNS failure, that text is unfriendly.

**Fix** Use a single friendly fallback when the message is a network-shape error: "Couldn't reach Gemini. Check your connection." Keep the original message for non-network errors (so debug info isn't lost).

---

## ISSUE-4 — Onboarding picker row meta truncates ugly

**Severity:** Low (cosmetic)
**Affected story:** US-6 / US-7
**Screen:** `onboarding.js` step 3, `.onb-row .onb-author`

**Repro** Open onboarding step 3 → rows show `<author> · <N> passages · <X.X>MB`. On a Pixel 3a width, lines like `James Clear · 715 passages · 3...` clip the size readout. Some longer titles also wrap clumsily (e.g. `How to Win Friends and In...`).

**Root cause** `.onb-author` lacks `text-overflow: ellipsis` with a single-line clip; `.onb-title` likewise wraps without bounds.

**Fix** Apply `white-space: nowrap; overflow: hidden; text-overflow: ellipsis` to `.onb-title` and `.onb-author`, plus `min-width: 0` on `.onb-meta` so flex children can actually shrink.

---

## Non-issues (verified, working)

- **Onboarding flow** (US-1..US-11) — welcome → key (invalid toast / valid persist / skip) → picker (preselect Atomic Habits + Art of War / Select all / per-row toggle / install N) → done. All correct. Idempotent on re-install (US-54 PASS).
- **Today plan rendering** (US-17, US-26) — 5 cards render with covers, footer flips to "Whole page done."
- **Done / Skip / Postpone** (US-20, US-21, US-22) — status writes, SFX per action, toast on postpone. PASS.
- **Library** (US-28, US-29) — rows with covers, click → bookDetail push, tabbar hides on detail.
- **Hardware back** (US-48) — pops detail to library cleanly.
- **Stats** (US-39) — ring + counts reflect plan state.
- **Profile** (US-40..US-46) — masked key, show/hide, sound toggle, theme seg-buttons. All persist via localStorage.
- **Light/dark switch** — Profile seg-buttons flip `data-theme` instantly; no FOUC on reload.
- **Add gating** (US-30) — Index button disabled until a PDF is picked.

## Won't-fix / by-design

- **Voice sheet auto-open** only fires on the first Today render per app launch. After dismissal, switching tabs and returning does not re-prompt. This is intentional anti-nag UX — "Dictate routine" CTA remains visible. Closed.
- **emulator DNS** to `generativelanguage.googleapis.com` resolves but fetch fails — known emulator limitation, not an app bug. Real-device path was chosen in TASKS.md decisions. Closed.
- **`daysActive: 0`** in Stats even after marking a card done today — the rollup counter increments on the yesterday-rollup pass, not on live marks. Acceptable for an MVP streak.
